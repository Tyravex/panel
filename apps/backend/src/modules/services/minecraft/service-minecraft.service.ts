import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MINECRAFT_NETWORK,
  type EggManifest,
  type MinecraftServiceConfiguration,
  type SaveMinecraftConfiguration,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { MinecraftVersionsService } from './minecraft-versions.service';
import { MinecraftSoftwareProvider } from '../software/providers/minecraft-software.provider';
import { eggDigest } from '@/modules/eggs/catalog/egg-source';
import { assertDomainAllocationChange } from '@/modules/domains/policy/domain-allocation-lock';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { minecraftPortOptions } from '@/modules/node-network/minecraft-port-options';
import { assertOwnerMinecraftNetwork } from './minecraft-network-policy';
import { resolveServiceAccess } from '../access/service-access.service';

@Injectable()
export class ServiceMinecraftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly versions: MinecraftVersionsService,
    private readonly software?: MinecraftSoftwareProvider,
  ) {}
  private async service(
    id: string,
    ownerId?: number,
    permission: string | readonly string[] = [
      'service:view',
      'service:software:view',
    ],
  ) {
    const access =
      ownerId !== undefined
        ? await resolveServiceAccess(this.prisma, ownerId, id, permission)
        : undefined;
    const service = await this.prisma.service.findFirst({
      where: { id },
      include: {
        egg: true,
        minecraftConfiguration: true,
        softwareConfiguration: true,
        portAllocation: true,
      },
    });
    const catalog = (
      service?.egg?.manifest as unknown as EggManifest | undefined
    )?.catalog;
    if (!service || catalog?.install.mode !== 'minecraft' || !catalog.minecraft)
      throw new NotFoundException('Minecraft service not found');
    return { service, catalog, access };
  }
  private async availableVersions(
    catalog: NonNullable<EggManifest['catalog']>,
  ) {
    const versions = await this.versions.list(catalog.minecraft!.versions);
    const engine = catalog.minecraft?.engine ?? 'vanilla';
    if (engine === 'vanilla') return versions;
    if (!this.software)
      throw new BadRequestException('SOFTWARE_INSTALLER_UNAVAILABLE');
    const supported = new Set(await this.software.versions(engine));
    return versions.filter((row) => supported.has(row.id));
  }
  async get(
    id: string,
    ownerId?: number,
  ): Promise<MinecraftServiceConfiguration> {
    const { service, catalog, access } = await this.service(id, ownerId);
    const canReadNetwork =
      !access || access.permissions.includes('service:network:view');
    const active = await this.prisma.job.count({
      where: {
        serviceId: id,
        status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
      },
    });
    const result: MinecraftServiceConfiguration = {
      engine: catalog.minecraft?.engine ?? 'vanilla',
      engineVersion: service.softwareConfiguration?.engineVersion ?? undefined,
      serviceId: id,
      networkAllocated:
        !!service.portAllocation &&
        service.portAllocation.nodeId === service.nodeId,
      ...(canReadNetwork
        ? {
            addressId: service.portAllocation?.addressId ?? null,
            allocatedPort:
              service.portAllocation?.nodeId === service.nodeId
                ? service.portAllocation.hostPort
                : null,
          }
        : {}),
      ...(ownerId === undefined
        ? {
            addresses: service.nodeId
              ? await this.prisma.nodeAddress.findMany({
                  where: {
                    nodeId: service.nodeId,
                    OR: [
                      { isEnabled: true },
                      { id: service.portAllocation?.addressId ?? '' },
                    ],
                  },
                  select: {
                    id: true,
                    name: true,
                    host: true,
                    isDefault: true,
                    isEnabled: true,
                  },
                  orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
                })
              : [],
          }
        : {}),
      editable: service.installStatus === 'DRAFT' && !active,
      expectedUpdatedAt: service.updatedAt.toISOString(),
      versions: await this.availableVersions(catalog),
      ...(ownerId === undefined
        ? {
            portOptions: await minecraftPortOptions(
              this.prisma,
              service.nodeId,
              id,
              service.portAllocation?.hostPort,
              service.portAllocation?.addressId ?? undefined,
            ),
          }
        : {}),
      configuration:
        service.minecraftConfiguration && service.portAllocation
          ? {
              version: service.minecraftConfiguration.version,
              javaMajor: service.minecraftConfiguration.javaMajor,
              ...(canReadNetwork
                ? { hostPort: service.portAllocation.hostPort }
                : {}),
              eulaAcceptedAt:
                service.minecraftConfiguration.eulaAcceptedAt.toISOString(),
            }
          : null,
    };
    if (ownerId !== undefined) {
      const current = await resolveServiceAccess(this.prisma, ownerId, id, [
        'service:view',
        'service:software:view',
      ]);
      if (!current.permissions.includes('service:network:view')) {
        delete result.addressId;
        delete result.allocatedPort;
        delete result.addresses;
        delete result.portOptions;
        if (result.configuration) delete result.configuration.hostPort;
      }
    }
    return result;
  }
  async save(
    actorId: number,
    id: string,
    input: SaveMinecraftConfiguration,
    ownerId?: number,
  ) {
    const original = await this.service(id, ownerId, [
      'service:view',
      'service:software:view',
      'service:software:manage',
    ]);
    const hostPort =
      input?.hostPort ??
      (ownerId !== undefined
        ? original.service.portAllocation?.hostPort
        : undefined);
    if (
      !input ||
      Object.keys(input).some(
        (key) =>
          ![
            'expectedUpdatedAt',
            'engineVersion',
            'version',
            'hostPort',
            'eulaAccepted',
            'addressId',
          ].includes(key),
      ) ||
      typeof input.version !== 'string' ||
      (input.addressId !== undefined &&
        (typeof input.addressId !== 'string' ||
          !input.addressId ||
          input.addressId.length > 100)) ||
      input.version.length > 100 ||
      input.eulaAccepted !== true ||
      typeof hostPort !== 'number' ||
      !Number.isSafeInteger(hostPort) ||
      hostPort < 1024 ||
      hostPort > 65535 ||
      typeof input.expectedUpdatedAt !== 'string' ||
      Number.isNaN(Date.parse(input.expectedUpdatedAt))
    )
      throw new BadRequestException(
        'Select a Minecraft version, a TCP port and accept the EULA',
      );
    if (ownerId !== undefined)
      assertOwnerMinecraftNetwork(
        original.service.portAllocation,
        original.service.nodeId,
        { ...input, hostPort },
      );
    // Reject stale or installed configurations before any potentially expensive upstream download.
    if (
      original.service.installStatus !== 'DRAFT' ||
      original.service.updatedAt.toISOString() !== input.expectedUpdatedAt
    )
      throw new ConflictException(
        'Service changed; reload Minecraft configuration',
      );
    if (
      input.engineVersion !== undefined &&
      (typeof input.engineVersion !== 'string' ||
        !/^[A-Za-z0-9_.+-]{1,80}$/.test(input.engineVersion))
    )
      throw new BadRequestException('SOFTWARE_VERSION_INVALID');
    const engine = original.catalog.minecraft?.engine ?? 'vanilla';
    if (engine !== 'vanilla' && !this.software)
      throw new BadRequestException('SOFTWARE_INSTALLER_UNAVAILABLE');
    const softwareArtifact =
      engine === 'vanilla'
        ? null
        : await this.software!.resolve(
            engine,
            input.version,
            input.engineVersion,
          );
    const artifact = await this.versions.resolve(
      input.version,
      original.catalog.minecraft!.versions,
    );
    if (
      !original.catalog.versions.some(
        (runtime) => runtime.version === String(artifact.javaMajor),
      )
    )
      throw new BadRequestException(
        'Java runtime is not available in this Egg',
      );
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${id} FOR UPDATE`;
        if (ownerId !== undefined)
          await resolveServiceAccess(tx, ownerId, id, [
            'service:view',
            'service:software:view',
            'service:software:manage',
          ]);
        const service = await tx.service.findUnique({
          where: { id },
          include: { egg: { include: { repository: true } } },
        });
        if (!service) throw new NotFoundException('Service not found');
        if (service.installStatus !== 'DRAFT')
          throw new ConflictException(
            'Minecraft configuration is locked after installation starts',
          );
        if (
          service.updatedAt.toISOString() !== input.expectedUpdatedAt ||
          service.eggId !== original.service.eggId ||
          eggDigest(service.egg?.manifest) !==
            eggDigest(original.service.egg?.manifest)
        )
          throw new ConflictException(
            'Service changed; reload Minecraft configuration',
          );
        if (!service.nodeId || !service.egg)
          throw new ConflictException(
            'Select a node and reload the Minecraft configuration',
          );
        await tx.$queryRaw`SELECT "id" FROM "EggRepository" WHERE "id" = ${service.egg.repositoryId} FOR SHARE`;
        const egg = await tx.egg.findUnique({
          where: { id: service.eggId! },
          include: { repository: true },
        });
        if (
          !egg ||
          !egg.isEnabled ||
          egg.repository.status !== 'ENABLED' ||
          egg.repository.archivedAt
        )
          throw new ConflictException('Minecraft Egg is unavailable');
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
          (await tx.serviceScheduleRun.count({
            where: { serviceId: id, status: 'RUNNING' },
          }))
        )
          throw new ConflictException('A service operation is active');
        if (
          (service.memoryMb ?? 0) < (engine === 'arclight' ? 4096 : 1024) ||
          (service.diskMb ?? 0) < 1024
        )
          throw new BadRequestException(
            'Minecraft requires at least 1024 MiB memory and disk',
          );
        const allocation = await tx.servicePortAllocation.findUnique({
          where: { serviceId: id },
        });
        if (ownerId !== undefined)
          assertOwnerMinecraftNetwork(allocation, service.nodeId, {
            ...input,
            hostPort,
          });
        if (
          allocation &&
          (allocation.hostPort !== hostPort ||
            (input.addressId !== undefined &&
              input.addressId !== allocation.addressId) ||
            allocation.nodeId !== service.nodeId)
        )
          await assertDomainAllocationChange(tx, id);
        if (ownerId === undefined)
          await allocatePortGroup(
            tx,
            id,
            service.nodeId,
            MINECRAFT_NETWORK,
            hostPort,
            input.addressId,
          );
        const configuration = {
          version: artifact.version,
          artifactUrl: artifact.url,
          artifactSha1: artifact.sha1,
          artifactBytes: artifact.bytes,
          javaMajor: artifact.javaMajor,
          eulaAcceptedAt: new Date(),
          eulaAcceptedById: actorId,
        };
        await tx.serviceMinecraftConfiguration.upsert({
          where: { serviceId: id },
          create: { serviceId: id, ...configuration },
          update: configuration,
        });
        // Initial recipes share the software identity store, but never pretend to be installed runtime snapshots.
        if (softwareArtifact)
          await tx.serviceSoftwareConfiguration.upsert({
            where: { serviceId: id },
            create: {
              serviceId: id,
              family: 'minecraft',
              engine,
              gameVersion: artifact.version,
              engineVersion: softwareArtifact.version,
              javaMajor: artifact.javaMajor,
              runtime: {
                initialEggId: service.eggId,
                initialArtifact: softwareArtifact,
              } as unknown as Prisma.InputJsonValue,
            },
            update: {
              engine,
              gameVersion: artifact.version,
              engineVersion: softwareArtifact.version,
              javaMajor: artifact.javaMajor,
              runtime: {
                initialEggId: service.eggId,
                initialArtifact: softwareArtifact,
              } as unknown as Prisma.InputJsonValue,
            },
          });
        else
          await tx.serviceSoftwareConfiguration.deleteMany({
            where: { serviceId: id },
          });
        await tx.serviceEggConfiguration.upsert({
          where: { serviceId: id },
          create: {
            serviceId: id,
            sourceType: 'FILES',
            profileId:
              softwareArtifact?.engine === 'arclight'
                ? softwareArtifact.loader!
                : null,
            runtimeVersion: String(artifact.javaMajor),
          },
          update: {
            sourceType: 'FILES',
            profileId:
              softwareArtifact?.engine === 'arclight'
                ? softwareArtifact.loader!
                : null,
            runtimeVersion: String(artifact.javaMajor),
            projectRepositoryUrl: null,
            projectRef: null,
            projectCommit: null,
            projectSubdirectory: null,
          },
        });
        await tx.service.update({
          where: { id },
          data: {
            dockerImage: original.catalog.versions.find(
              (runtime) => runtime.version === String(artifact.javaMajor),
            )!.image,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'SERVICE_MINECRAFT_CONFIGURED',
            targetType: 'SERVICE',
            targetId: id,
            metadata: {
              version: artifact.version,
              javaMajor: artifact.javaMajor,
              hostPort,
              eulaAccepted: true,
            },
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException(
          'This TCP port is already allocated on the node',
        );
      throw error;
    }
    return this.get(id, ownerId);
  }
}
