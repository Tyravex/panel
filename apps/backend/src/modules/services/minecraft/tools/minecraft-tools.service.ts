import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MINECRAFT_TOOL_READS,
  type EggManifest,
  type MinecraftToolInput,
  type MinecraftToolRead,
  type MinecraftToolsAvailability,
} from '@shared/types';
import sharp from 'sharp';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import { minecraftToolInput } from './minecraft-tool-input';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { createHash } from 'node:crypto';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import { streamMinecraftExport } from './minecraft-export';
import type { Response } from 'express';
import { resolveServiceAccess } from '../../access/service-access.service';
import {
  MINECRAFT_READ_PERMISSIONS,
  minecraftWorkspacePermissions,
} from '../../access/minecraft-workspace.policy';
import { presentMinecraftDiagnostics } from './minecraft-tool-presentation';
@Injectable()
export class MinecraftToolsService {
  constructor(
    private readonly db: PrismaService,
    private readonly agent: AgentWebSocketLifecycle,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly remote: RemoteJsonService,
  ) {}
  private async service(
    id: string,
    actor: number,
    admin: boolean,
    required: string | readonly string[] = 'service:view',
  ) {
    const access = await resolveServiceAccess(
      this.db,
      actor,
      id,
      required,
      admin,
    );
    const service = await this.db.service.findFirst({
      where: { id },
      include: { egg: true },
    });
    if (
      !service ||
      (service.egg?.manifest as unknown as EggManifest)?.catalog?.install
        .mode !== 'minecraft'
    )
      throw new NotFoundException('MC_SERVICE_NOT_FOUND');
    return { ...service, access };
  }
  async availability(
    id: string,
    actor: number,
    admin = false,
    permissions: string[] = [],
  ): Promise<MinecraftToolsAvailability> {
    const service = await this.service(id, actor, admin);
    if (
      !admin &&
      !Object.values(MINECRAFT_READ_PERMISSIONS).some((permission) =>
        service.access.permissions.includes(permission as never),
      )
    )
      throw new ForbiddenException('SERVICE_PERMISSION_REQUIRED');
    const extendedTools =
      !!service.nodeId &&
      this.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.minecraft.extensions.v1');
    return {
      serviceId: id,
      serviceName: service.name,
      installed: service.installStatus === 'INSTALLED',
      agentReady:
        !!service.nodeId &&
        this.agent.isNodeConnected(service.nodeId) &&
        this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.minecraft.tools.v1'),
      canManage: admin
        ? permissions.includes('service:manage:any')
        : service.access.permissions.includes('service:minecraft:manage'),
      canModerate: admin
        ? permissions.includes('service:minecraft:moderate:any')
        : service.access.permissions.includes('service:minecraft:moderate'),
      canOp: admin
        ? permissions.includes('service:minecraft:op:any')
        : service.access.permissions.includes('service:minecraft:op'),
      canDeleteWorld: admin
        ? permissions.includes('service:minecraft:worlds:delete:any')
        : service.access.permissions.includes(
            'service:minecraft:worlds:delete',
          ),
      canTeleport: admin
        ? extendedTools &&
          permissions.includes('service:minecraft:teleport:any')
        : extendedTools &&
          service.access.permissions.includes('service:minecraft:teleport'),
      canGameplay: admin
        ? extendedTools &&
          permissions.includes('service:minecraft:gameplay:any')
        : extendedTools &&
          service.access.permissions.includes('service:minecraft:gameplay'),
      canGive: admin
        ? extendedTools && permissions.includes('service:minecraft:give:any')
        : extendedTools &&
          service.access.permissions.includes('service:minecraft:give'),
    };
  }
  async download(
    id: string,
    actor: number,
    operationId: string,
    response: Response,
    admin = false,
  ) {
    await this.service(id, actor, admin, [
      'service:view',
      'service:minecraft:worlds:view',
      'service:files:read',
      'service:files:secrets',
    ]);
    return streamMinecraftExport(
      this.db,
      this.workspace,
      actor,
      id,
      operationId,
      response,
      admin,
    );
  }
  async read(id: string, actor: number, operation: string, admin = false) {
    if (!(MINECRAFT_TOOL_READS as readonly string[]).includes(operation))
      throw new NotFoundException('MC_INVALID_REQUEST');
    const service = await this.service(id, actor, admin, [
      'service:view',
      ...minecraftWorkspacePermissions(operation),
    ]);
    const result = await this.workspace.readRuntime(
      actor,
      id,
      operation as MinecraftToolRead,
      admin,
    );
    if (operation === 'minecraft.diagnostics.read') {
      const last = result.lastOperation as
        | {
            id?: unknown;
            serviceId?: unknown;
            nodeId?: unknown;
            status?: unknown;
            result?: { ok?: unknown; error?: unknown; data?: unknown };
          }
        | undefined;
      if (
        last &&
        typeof last.id === 'string' &&
        last.serviceId === id &&
        last.nodeId === service.nodeId &&
        ['COMPLETED', 'FAILED'].includes(String(last.status)) &&
        typeof last.result?.ok === 'boolean'
      ) {
        const encoded = JSON.stringify(last.result);
        await this.db.serviceWorkspaceOperation.updateMany({
          where: {
            id: last.id,
            serviceId: id,
            nodeId: service.nodeId!,
            operation: { startsWith: 'minecraft.' },
            status: 'UNKNOWN',
          },
          data: {
            status: last.result.ok ? 'COMPLETED' : 'FAILED',
            resultHash: createHash('sha256').update(encoded).digest('hex'),
            resultEncrypted: encryptServiceEnvironment(`workspace:${id}`, {
              payload: encoded,
            }),
            requestEncrypted: encryptServiceEnvironment(`workspace:${id}`, {
              payload: JSON.stringify({ redacted: true }),
            }),
            finishedAt: new Date(),
          },
        });
      }
    }
    return operation === 'minecraft.diagnostics.read'
      ? presentMinecraftDiagnostics(result)
      : result;
  }
  async write(
    id: string,
    actor: number,
    operation: string,
    input: unknown,
    admin = false,
    permissions: string[] = [],
  ) {
    if (operation === 'minecraft.extensions.apply')
      throw new ForbiddenException('MC_EXTENSION_PLAN_REQUIRED');
    minecraftToolInput(operation, input);
    const service = await this.service(id, actor, admin, [
      'service:view',
      ...minecraftWorkspacePermissions(operation, { tool: input }),
    ]);
    if (
      ((operation === 'minecraft.player.action' &&
        ['teleport', 'gamemode', 'heal', 'feed', 'give'].includes(
          input.action ?? '',
        )) ||
        (operation === 'minecraft.world.create' &&
          (input.values?.template ||
            (input.values?.generator &&
              input.values.generator !== 'default')))) &&
      (!service.nodeId ||
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.minecraft.extensions.v1'))
    )
      throw new ConflictException('MC_AGENT_UNAVAILABLE');
    if (service.installStatus !== 'INSTALLED')
      throw new ConflictException('MC_NOT_INSTALLED');
    const required =
      operation === 'minecraft.world.delete'
        ? 'service:minecraft:worlds:delete:any'
        : operation === 'minecraft.player.action'
          ? input.action === 'teleport'
            ? 'service:minecraft:teleport:any'
            : ['gamemode', 'heal', 'feed'].includes(input.action ?? '')
              ? 'service:minecraft:gameplay:any'
              : input.action === 'give'
                ? 'service:minecraft:give:any'
                : ['op', 'deop'].includes(input.action ?? '')
                  ? 'service:minecraft:op:any'
                  : 'service:minecraft:moderate:any'
          : 'service:manage:any';
    if (admin && !permissions.includes(required))
      throw new ForbiddenException('MC_PERMISSION_REQUIRED');
    if (
      (operation === 'minecraft.world.delete' ||
        operation === 'minecraft.recovery.acknowledge' ||
        (operation === 'minecraft.player.action' &&
          ['op', 'deop'].includes(input.action ?? ''))) &&
      input.confirmation !== service.name
    )
      throw new ConflictException('MC_CONFIRMATION_REQUIRED');
    const data: MinecraftToolInput = { ...input };
    delete data.confirmation;
    if (
      operation === 'minecraft.player.action' &&
      !data.uuid &&
      /^[A-Za-z0-9_]{1,16}$/.test(data.name ?? '') &&
      ['whitelist-add', 'ban', 'op'].includes(data.action ?? '')
    ) {
      try {
        const profile = (await this.remote.getJson(
          `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(data.name!)}`,
        )) as { id?: unknown; name?: unknown };
        if (
          typeof profile.id === 'string' &&
          /^[a-f0-9]{32}$/i.test(profile.id) &&
          typeof profile.name === 'string' &&
          profile.name.toLowerCase() === data.name!.toLowerCase()
        )
          data.uuid = profile.id.replace(
            /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
            '$1-$2-$3-$4-$5',
          );
      } catch {
        /* Offline-mode identities are resolved by the agent. */
      }
    }
    if (operation === 'minecraft.icon.save' && data.contentBase64) {
      try {
        const image = Buffer.from(data.contentBase64, 'base64');
        if (image.length > 5 * 1024 * 1024) throw new Error('MC_ICON_INVALID');
        const processor = sharp(image, {
          limitInputPixels: 25_000_000,
          animated: false,
        });
        const metadata = await processor.metadata();
        if (
          !metadata.format ||
          !['png', 'jpeg', 'webp'].includes(metadata.format)
        )
          throw new Error('MC_ICON_INVALID');
        data.contentBase64 = (
          await processor
            .rotate()
            .resize(64, 64, { fit: 'cover' })
            .png()
            .toBuffer()
        ).toString('base64');
      } catch {
        throw new ConflictException('MC_ICON_INVALID');
      }
    }
    const result = await this.workspace.execute(
      actor,
      id,
      operation,
      { tool: data },
      admin,
    );
    if (
      operation === 'minecraft.recovery.acknowledge' &&
      result.acknowledged === true &&
      Array.isArray(result.requestIds) &&
      result.requestIds.every((value: unknown) => typeof value === 'string')
    )
      await this.db.serviceWorkspaceOperation.updateMany({
        where: {
          id: { in: result.requestIds },
          serviceId: id,
          nodeId: service.nodeId!,
          operation: { startsWith: 'minecraft.' },
          status: 'UNKNOWN',
        },
        data: { status: 'FAILED', finishedAt: new Date() },
      });
    return result;
  }
}
