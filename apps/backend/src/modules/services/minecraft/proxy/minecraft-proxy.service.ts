import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MINECRAFT_NETWORK,
  isMinecraftProxySettings,
  type EggManifest,
  type MinecraftProxyView,
  type SaveMinecraftProxyConfiguration,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../../access/service-access.service';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { MinecraftProxyProvider } from './minecraft-proxy.provider';
import { minecraftProxyProject } from './minecraft-proxy-project';

@Injectable()
export class MinecraftProxyService {
  constructor(
    private readonly db: PrismaService,
    private readonly provider: MinecraftProxyProvider,
  ) {}
  private async service(id: string, actor?: number, write = false) {
    if (actor !== undefined)
      await resolveServiceAccess(this.db, actor, id, [
        'service:view',
        'service:software:view',
        'service:network:view',
        ...(write ? ['service:software:manage'] : []),
      ]);
    const service = await this.db.service.findUnique({
      where: { id },
      include: { egg: true, softwareConfiguration: true, portAllocation: true },
    });
    const engine = (service?.egg?.manifest as unknown as EggManifest)?.catalog
      ?.proxy?.engine;
    if (!service || !engine) throw new NotFoundException('PROXY_NOT_FOUND');
    return { service, engine };
  }
  async get(id: string, actor?: number): Promise<MinecraftProxyView> {
    const { service, engine } = await this.service(id, actor);
    const definition = (
      service.softwareConfiguration?.runtime as unknown as {
        proxyDefinition?: {
          input: SaveMinecraftProxyConfiguration;
          artifact: { version: string };
        };
      }
    )?.proxyDefinition;
    const candidates = await this.db.service.findMany({
      where: {
        userId: service.userId,
        id: { not: id },
        installStatus: 'INSTALLED',
        ...(actor !== undefined && actor !== service.userId
          ? {
              members: {
                some: {
                  userId: actor,
                  permissions: {
                    hasEvery: [
                      'service:view',
                      'service:network:view',
                      'service:software:manage',
                    ],
                  },
                },
              },
            }
          : {}),
      },
      include: { egg: true, node: { select: { name: true } } },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return {
      engine,
      installed: service.installStatus === 'INSTALLED',
      editable: ['DRAFT', 'INSTALLED', 'FAILED'].includes(
        service.installStatus,
      ),
      expectedUpdatedAt: service.updatedAt.toISOString(),
      allocatedPort: service.portAllocation?.hostPort ?? null,
      versions: await this.provider.versions(engine),
      configuration: definition
        ? { ...definition.input, artifactVersion: definition.artifact.version }
        : null,
      candidates: candidates
        .filter(
          (row) =>
            (row.egg?.manifest as unknown as EggManifest)?.catalog?.install
              .mode === 'minecraft',
        )
        .map((row) => ({
          id: row.id,
          name: row.name,
          nodeName: row.node?.name ?? null,
        })),
    };
  }
  async save(
    id: string,
    input: SaveMinecraftProxyConfiguration,
    actor?: number,
    auditActor = actor,
  ) {
    const { service: original, engine } = await this.service(id, actor, true);
    if (
      !input ||
      Object.keys(input).some(
        (key) =>
          ![
            'expectedUpdatedAt',
            'version',
            'build',
            'motd',
            'maxPlayers',
            'backends',
            'fallback',
          ].includes(key),
      ) ||
      typeof input.expectedUpdatedAt !== 'string' ||
      original.updatedAt.toISOString() !== input.expectedUpdatedAt ||
      !Array.isArray(input.backends) ||
      input.backends.some(
        (row) =>
          !row ||
          Object.keys(row).some((key) => !['serviceId', 'name'].includes(key)),
      ) ||
      !isMinecraftProxySettings({
        engine,
        motd: input.motd,
        maxPlayers: input.maxPlayers,
        backends: input.backends.map((row) => ({
          ...row,
          host: 'validation.example',
          port: 25565,
        })),
        fallback: input.fallback,
      })
    )
      throw new BadRequestException('PROXY_INVALID_CONFIGURATION');
    const existing = (
      original.softwareConfiguration?.runtime as unknown as {
        proxyDefinition?: {
          input: SaveMinecraftProxyConfiguration;
          artifact: unknown;
        };
      }
    )?.proxyDefinition;
    // Configuration edits do not silently replace an already installed executable.
    if (
      original.installStatus === 'INSTALLED' &&
      (!existing ||
        input.version !== existing.input.version ||
        input.build !== existing.input.build)
    )
      throw new ConflictException('PROXY_REINSTALL_REQUIRED');
    const artifact =
      original.installStatus === 'INSTALLED'
        ? existing!.artifact
        : await this.provider.resolve(engine, input.version, input.build);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.service.findUnique({
        where: { id },
        include: { egg: { include: { repository: true } } },
      });
      if (actor !== undefined)
        await resolveServiceAccess(tx, actor, id, [
          'service:view',
          'service:software:manage',
          'service:network:view',
        ]);
      // Delegated access to a proxy does not reveal or attach unrelated backend services.
      if (actor !== undefined && actor !== original.userId)
        for (const backend of input.backends)
          await resolveServiceAccess(tx, actor, backend.serviceId, [
            'service:view',
            'service:network:view',
            'service:software:manage',
          ]);
      if (
        !current ||
        current.updatedAt.toISOString() !== input.expectedUpdatedAt ||
        current.eggId !== original.eggId ||
        !current.nodeId ||
        !current.egg?.isEnabled ||
        current.egg.repository.status !== 'ENABLED'
      )
        throw new ConflictException('PROXY_CONFIGURATION_CHANGED');
      if (
        (await tx.job.count({
          where: {
            serviceId: id,
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
        })) ||
        (await tx.serviceWorkspaceOperation.count({
          where: {
            serviceId: id,
            status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
          },
        })) ||
        (await tx.serviceSoftwareOperation.count({
          where: { serviceId: id, status: { in: ['EXECUTING', 'UNKNOWN'] } },
        })) ||
        (await tx.serviceScheduleRun.count({
          where: { serviceId: id, status: 'RUNNING' },
        }))
      )
        throw new ConflictException('PROXY_OPERATION_ACTIVE');
      if ((current.memoryMb ?? 0) < 512 || (current.diskMb ?? 0) < 1024)
        throw new BadRequestException('PROXY_RESOURCE_LIMITS');
      const port = await tx.servicePortAllocation.findUnique({
        where: { serviceId: id },
      });
      if (actor !== undefined && (!port || port.nodeId !== current.nodeId))
        throw new BadRequestException('PROXY_PORT_REQUIRED');
      if (actor === undefined)
        await allocatePortGroup(tx, id, current.nodeId, MINECRAFT_NETWORK);
      const runtime = {
        proxyDefinition: { input, artifact },
      } as unknown as Prisma.InputJsonValue;
      const software = {
        family: 'minecraft-proxy',
        engine,
        engineVersion: input.version,
        javaMajor: 25,
        management: 'MANAGED',
        runtime,
      };
      await tx.serviceSoftwareConfiguration.upsert({
        where: { serviceId: id },
        create: { serviceId: id, ...software },
        update: software,
      });
      await minecraftProxyProject(tx, id, current.nodeId);
      await tx.serviceEggConfiguration.upsert({
        where: { serviceId: id },
        create: { serviceId: id, sourceType: 'FILES', runtimeVersion: '25' },
        update: { runtimeVersion: '25' },
      });
      await tx.service.update({
        where: { id },
        data: { updatedAt: new Date() },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: auditActor,
          action: 'SERVICE_MINECRAFT_CONFIGURED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: {
            engine,
            version: input.version,
            backendServiceIds: input.backends.map((row) => row.serviceId),
            mode: 'minecraft-proxy',
          },
        },
      });
    });
    return this.get(id, actor);
  }
}
