import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  EggManifest,
  ServiceSoftwareView,
  SoftwareOperationSummary,
  SoftwareSelection,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';
import { resolveServiceAccess } from '../access/service-access.service';
import {
  eggEngine,
  softwareFamily,
  MINECRAFT_ENGINES,
  executableEngines,
} from './engine-catalog';

export function publicSoftwareOperation(row: {
  id: string;
  action: string;
  status: string;
  phase: string;
  progress: number;
  createdAt: Date;
  finishedAt: Date | null;
  errorCode: string | null;
  backupId: string | null;
  target: unknown;
}): SoftwareOperationSummary {
  return {
    id: row.id,
    action: row.action as SoftwareOperationSummary['action'],
    status: row.status as SoftwareOperationSummary['status'],
    phase: row.phase,
    progress: row.progress,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    errorCode: row.errorCode,
    backupId: row.backupId,
    target: row.target as SoftwareSelection,
  };
}
@Injectable()
export class SoftwareViewService {
  constructor(
    private readonly db: PrismaService,
    private readonly agent: AgentWebSocketLifecycle,
    private readonly workspace: ServiceWorkspaceBroker,
  ) {}
  async versionEgg(id: string) {
    return this.db.egg.findFirst({
      where: {
        id,
        isEnabled: true,
        repository: { status: 'ENABLED', archivedAt: null },
      },
    });
  }
  async service(
    id: string,
    ownerId?: number,
    permission = 'service:software:view',
  ) {
    if (ownerId !== undefined)
      await resolveServiceAccess(this.db, ownerId, id, permission);
    const service = await this.db.service.findFirst({
      where: { id },
      include: {
        egg: { include: { repository: true } },
        eggConfiguration: true,
        minecraftConfiguration: true,
        portAllocation: true,
        portReservations: true,
        category: true,
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }
  async get(
    id: string,
    ownerId?: number,
    actorId?: number,
  ): Promise<ServiceSoftwareView> {
    const service = await this.service(id, ownerId);
    const access =
      ownerId !== undefined
        ? await resolveServiceAccess(
            this.db,
            ownerId,
            id,
            'service:software:view',
          )
        : null;
    const manifest = service.egg?.manifest as unknown as EggManifest | null;
    const family = softwareFamily(manifest);
    let storageReady = true;
    const [configuration, history, active] = await Promise.all([
      this.db.serviceSoftwareConfiguration.findUnique({
        where: { serviceId: id },
      }),
      this.db.serviceSoftwareOperation.findMany({
        where: { serviceId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.db.serviceSoftwareOperation.findFirst({
        where: {
          serviceId: id,
          OR: [
            { status: { in: ['EXECUTING', 'UNKNOWN'] } },
            { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
          ],
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]).catch((error: unknown) => {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2021'
      ) {
        storageReady = false;
        return [null, [], null] as const;
      }
      throw error;
    });
    const available = await this.db.egg.findMany({
      where: {
        isEnabled: true,
        repository: { status: 'ENABLED' },
        ...(service.egg && manifest
          ? { manifest: { path: ['category'], equals: manifest.category } }
          : { id: '' }),
      },
      select: {
        id: true,
        key: true,
        name: true,
        version: true,
        manifest: true,
      },
    });
    const eggs = available
      .filter(
        (e) => softwareFamily(e.manifest as unknown as EggManifest) === family,
      )
      .map((e) => ({
        id: e.id,
        key: e.key,
        name: e.name,
        version: e.version,
        engine: eggEngine(e.key, e.manifest as unknown as EggManifest),
      }));
    const caps = service.nodeId
      ? this.agent.getNodeCapabilities(service.nodeId)
      : [];
    const engine =
      configuration?.engine ?? eggEngine(service.egg?.key ?? '', manifest);
    const reader = actorId ?? ownerId;
    const observed =
      !active &&
      reader !== undefined &&
      service.installStatus === 'INSTALLED' &&
      caps.includes('service.software.v1')
        ? await this.workspace
            .readRuntime(reader, id, 'software.detect', ownerId === undefined)
            .catch(() => null)
        : null;
    const detected =
      observed && typeof observed.engine === 'string'
        ? observed.engine
        : (configuration?.detectedEngine ?? null);
    const management =
      configuration?.management === 'CUSTOM' ||
      (detected && detected !== engine) ||
      observed?.changed === true
        ? 'CUSTOM'
        : 'MANAGED';
    return {
      serviceId: id,
      serviceName: service.name,
      expectedUpdatedAt: service.updatedAt.toISOString(),
      installed: service.installStatus === 'INSTALLED',
      storageReady,
      identity: {
        family,
        engine,
        gameVersion:
          configuration?.gameVersion ??
          service.minecraftConfiguration?.version ??
          null,
        engineVersion: configuration?.engineVersion ?? null,
        javaMajor:
          configuration?.javaMajor ??
          service.minecraftConfiguration?.javaMajor ??
          null,
        management,
        detectedEngine: detected,
        detectedVersion: configuration?.detectedVersion ?? null,
        detectedAt: configuration?.detectedAt?.toISOString() ?? null,
        detection: detected
          ? 'DETECTED'
          : engine === 'custom'
            ? 'UNKNOWN'
            : 'CONFIGURED',
      },
      egg: service.egg
        ? {
            id: service.egg.id,
            key: service.egg.key,
            name: service.egg.name,
            version: service.egg.version,
          }
        : null,
      engines:
        family === 'minecraft'
          ? MINECRAFT_ENGINES.map((row) => ({
              id: row.id,
              name: row.name,
              family,
              extensions: [...row.extensions],
              available:
                executableEngines.has(row.id) &&
                (row.id !== 'quilt' ||
                  caps.includes('service.minecraft.quilt.v1')) &&
                (row.id !== 'folia' ||
                  caps.includes('service.minecraft.folia.v1')) &&
                (row.id !== 'arclight' ||
                  caps.includes('service.minecraft.arclight.v1')) &&
                (row.id !== 'spongevanilla' ||
                  caps.includes('service.minecraft.spongevanilla.v1')) &&
                (row.id !== 'canvas' ||
                  caps.includes('service.minecraft.canvas.v1')) &&
                eggs.some((egg) => egg.engine === row.id) &&
                (row.id === 'vanilla' ||
                  caps.includes('service.minecraft.engines.v1')),
              reason:
                (row.id === 'arclight' &&
                  !caps.includes('service.minecraft.arclight.v1')) ||
                (row.id === 'spongevanilla' &&
                  !caps.includes('service.minecraft.spongevanilla.v1')) ||
                (row.id === 'canvas' &&
                  !caps.includes('service.minecraft.canvas.v1')) ||
                (row.id === 'folia' &&
                  !caps.includes('service.minecraft.folia.v1')) ||
                (row.id === 'quilt' &&
                  !caps.includes('service.minecraft.quilt.v1'))
                  ? 'SOFTWARE_INSTALLER_UNAVAILABLE'
                  : !executableEngines.has(row.id)
                    ? 'SOFTWARE_INSTALLER_UNAVAILABLE'
                    : !eggs.some((egg) => egg.engine === row.id)
                      ? 'SOFTWARE_EGG_REQUIRED'
                      : row.id !== 'vanilla' &&
                          !caps.includes('service.minecraft.engines.v1')
                        ? 'SOFTWARE_INSTALLER_UNAVAILABLE'
                        : undefined,
              eggIds: eggs.filter((e) => e.engine === row.id).map((e) => e.id),
            }))
          : [
              {
                id: engine,
                name: engine,
                family,
                extensions: [],
                available: true,
                eggIds: eggs.map((e) => e.id),
              },
            ],
      eggs,
      agentReady:
        !!service.nodeId &&
        this.agent.isNodeConnected(service.nodeId) &&
        caps.includes('service.software.v1'),
      canManage:
        storageReady &&
        service.installStatus === 'INSTALLED' &&
        (!access || access.permissions.includes('service:software:manage')),
      canReset:
        storageReady &&
        service.installStatus === 'INSTALLED' &&
        (!access || access.isOwner),
      active: active ? publicSoftwareOperation(active) : null,
      history: history.map(publicSoftwareOperation),
    };
  }
}
