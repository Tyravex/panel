import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  EggManifest,
  MinecraftExtensionPlan,
  MinecraftExtensionsView,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import { ModrinthProvider } from './modrinth.provider';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { resolveServiceAccess } from '../../access/service-access.service';

@Injectable()
export class MinecraftExtensionsService {
  private resolving = 0;
  private plans = new Map<
    string,
    {
      actor: number;
      serviceId: string;
      updatedAt: number;
      plan: MinecraftExtensionPlan;
    }
  >();
  constructor(
    private readonly db: PrismaService,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly provider: ModrinthProvider,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  private async service(
    id: string,
    actor: number,
    admin: boolean,
    permissions: string[],
    write = false,
  ) {
    const access = await resolveServiceAccess(
      this.db,
      actor,
      id,
      [
        'service:view',
        'service:minecraft:extensions:view',
        ...(write ? ['service:minecraft:extensions'] : []),
      ],
      admin,
    );
    if (
      admin &&
      !permissions.includes(
        write ? 'service:minecraft:extensions:any' : 'service:read:any',
      )
    )
      throw new ForbiddenException('MC_PERMISSION_REQUIRED');
    const service = await this.db.service.findFirst({
      where: { id },
      include: {
        egg: true,
        minecraftConfiguration: true,
        softwareConfiguration: true,
      },
    });
    if (
      !service ||
      (service.egg?.manifest as unknown as EggManifest)?.catalog?.install
        .mode !== 'minecraft'
    )
      throw new NotFoundException('MC_SERVICE_NOT_FOUND');
    if (service.installStatus !== 'INSTALLED')
      throw new ConflictException('MC_NOT_INSTALLED');
    if (
      !service.nodeId ||
      !this.agent.isNodeConnected(service.nodeId) ||
      !this.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.minecraft.extensions.v1')
    )
      throw new ConflictException('MC_AGENT_UNAVAILABLE');
    const engine =
      service.softwareConfiguration?.engine ??
      service.egg?.key.split('.').pop() ??
      'vanilla';
    const gameVersion =
      service.softwareConfiguration?.gameVersion ??
      service.minecraftConfiguration?.version;
    if (!gameVersion)
      throw new ConflictException('MC_EXTENSION_VERSION_REQUIRED');
    return {
      service,
      engine,
      gameVersion,
      canManage: admin
        ? permissions.includes('service:minecraft:extensions:any')
        : access.permissions.includes('service:minecraft:extensions'),
    };
  }
  async view(
    id: string,
    actor: number,
    admin = false,
    permissions: string[] = [],
  ) {
    const { engine, gameVersion, canManage } = await this.service(
      id,
      actor,
      admin,
      permissions,
    );
    const snapshot = await this.workspace.readRuntime(
      actor,
      id,
      'minecraft.extensions.read',
      admin,
    );
    return { ...snapshot, engine, gameVersion, canManage };
  }
  async search(
    id: string,
    actor: number,
    query: string,
    admin = false,
    permissions: string[] = [],
  ) {
    const { engine, gameVersion } = await this.service(
      id,
      actor,
      admin,
      permissions,
    );
    const result = await this.provider.search(query, engine, gameVersion);
    await this.service(id, actor, admin, permissions);
    return result;
  }
  async prepare(
    id: string,
    actor: number,
    project: unknown,
    admin = false,
    permissions: string[] = [],
  ) {
    if (typeof project !== 'string')
      throw new BadRequestException('MC_INVALID_REQUEST');
    const { service, engine, gameVersion } = await this.service(
      id,
      actor,
      admin,
      permissions,
      true,
    );
    const snapshot = (await this.workspace.readRuntime(
      actor,
      id,
      'minecraft.extensions.read',
      admin,
    )) as unknown as MinecraftExtensionsView;
    if (this.resolving >= 2) throw new ConflictException('MC_EXTENSION_BUSY');
    this.resolving++;
    const resolved = await this.provider
      .resolve(
        project,
        engine,
        gameVersion,
        service.softwareConfiguration?.engineVersion,
      )
      .finally(() => {
        this.resolving--;
      });
    const { files, pack } = resolved;
    await this.service(id, actor, admin, permissions, true);
    const replacing = new Set(files.map((file) => file.projectId));
    const effective = [
      ...snapshot.installed.filter((file) => !replacing.has(file.projectId)),
      ...files,
    ];
    if (
      resolved.incompatible?.some((conflict) =>
        effective.some(
          (file) =>
            file.projectId === conflict.projectId &&
            (!conflict.versionId || file.versionId === conflict.versionId),
        ),
      )
    )
      throw new ConflictException('MC_EXTENSION_DEPENDENCY_CONFLICT');
    const destination = (file: (typeof files)[number]) =>
      file.destination ??
      `${file.kind === 'plugin' ? 'plugins' : 'mods'}/${file.filename}`;
    const remove = snapshot.installed
      .filter(
        (file) =>
          replacing.has(file.projectId) &&
          !files.some((next) => destination(next) === destination(file)),
      )
      .map(destination);
    for (const previous of snapshot.installed)
      if (
        files.some(
          (file) =>
            destination(file) === destination(previous) &&
            file.projectId !== previous.projectId,
        )
      )
        remove.push(destination(previous));
    if (
      !remove.length &&
      files.every((file) =>
        snapshot.installed.some(
          (installed) =>
            destination(installed) === destination(file) &&
            installed.sha512 === file.sha512 &&
            installed.versionId === file.versionId,
        ),
      )
    )
      throw new ConflictException('MC_EXTENSION_UP_TO_DATE');
    const plan: MinecraftExtensionPlan = {
      id: randomUUID(),
      expiresAt: new Date(Date.now() + 10 * 60000).toISOString(),
      revision: snapshot.revision,
      engine,
      gameVersion,
      files,
      remove,
      pack,
      backupRequired: true,
      bytes: files.reduce((total, file) => total + file.size, 0),
    };
    for (const [key, value] of this.plans)
      if (Date.parse(value.plan.expiresAt) <= Date.now())
        this.plans.delete(key);
    for (const [key, value] of this.plans)
      if (value.actor === actor && value.serviceId === id)
        this.plans.delete(key);
    if (this.plans.size >= 32) throw new ConflictException('MC_EXTENSION_BUSY');
    this.plans.set(plan.id, {
      actor,
      serviceId: id,
      updatedAt: service.updatedAt.getTime(),
      plan,
    });
    return plan;
  }
  async apply(
    id: string,
    actor: number,
    planId: unknown,
    confirmed: unknown,
    admin = false,
    permissions: string[] = [],
  ) {
    const {
      service,
      engine: currentEngine,
      gameVersion: currentGameVersion,
    } = await this.service(id, actor, admin, permissions, true);
    const stored =
      typeof planId === 'string' ? this.plans.get(planId) : undefined;
    if (
      !stored ||
      stored.actor !== actor ||
      stored.serviceId !== id ||
      Date.parse(stored.plan.expiresAt) <= Date.now() ||
      stored.updatedAt !== service.updatedAt.getTime() ||
      stored.plan.engine !== currentEngine ||
      stored.plan.gameVersion !== currentGameVersion ||
      (stored.plan.pack &&
        stored.plan.pack.loaderVersion !==
          service.softwareConfiguration?.engineVersion)
    )
      throw new ConflictException('MC_EXTENSION_PLAN_EXPIRED');
    if (confirmed !== service.name)
      throw new ConflictException('MC_CONFIRMATION_REQUIRED');
    // Consume before dispatch: an unknown result must never replay automatically.
    this.plans.delete(stored.plan.id);
    const { engine, gameVersion, files, remove, revision, pack } = stored.plan;
    return this.workspace.execute(
      actor,
      id,
      'minecraft.extensions.apply',
      {
        tool: {
          revision,
          extensionPlan: { engine, gameVersion, files, remove, pack },
        },
      },
      admin,
    );
  }
}
