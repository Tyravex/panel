import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  EggManifest,
  PreviewSoftwareChange,
  ServiceInstallPayloadV2,
  SoftwareChangePreview,
} from '@shared/types';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';
import { mapServiceInstallPayload } from '@/modules/jobs/service-install-payload.mapper';
import { createServiceInstallSnapshotV2 } from '@/modules/jobs/service-install-snapshot';
import { validateEggManifest } from '@/modules/eggs/egg-manifest.validator';
import { isServiceInstallPayloadV2 } from '@/modules/nodes/protocol/service-install-v2';
import { serviceNetworkSnapshot } from '@/modules/node-network/service-network-snapshot';
import { MinecraftVersionsService } from '../minecraft/minecraft-versions.service';
import { SoftwareViewService } from './software-view.service';
import { MinecraftSoftwareProvider } from './providers/minecraft-software.provider';
import {
  softwareFamily,
  eggEngine,
  validateSoftwareTransition,
  executableEngines,
} from './engine-catalog';
import { exact, object, softwareError, version } from './software-errors';
import type { SoftwarePlan } from './software-plan.types';
import { assertArclightProfileTransition } from './arclight-profile-policy';
export const softwareJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

@Injectable()
export class SoftwarePlanService {
  constructor(
    private readonly db: PrismaService,
    private readonly views: SoftwareViewService,
    private readonly versions: MinecraftVersionsService,
    private readonly provider: MinecraftSoftwareProvider,
  ) {}
  async preview(
    actorId: number,
    id: string,
    input: PreviewSoftwareChange,
    ownerId?: number,
  ): Promise<SoftwareChangePreview> {
    exact(input, [
      'expectedUpdatedAt',
      'action',
      'target',
      'startAfter',
      'restoreOperationId',
    ]);
    exact(input.target, [
      'eggId',
      'engine',
      'gameVersion',
      'engineVersion',
      'management',
    ]);
    if (
      typeof input.expectedUpdatedAt !== 'string' ||
      !['CHANGE', 'REINSTALL', 'RESET', 'RESTORE', 'ADOPT'].includes(
        input.action,
      ) ||
      typeof input.startAfter !== 'boolean' ||
      !['MANAGED', 'CUSTOM'].includes(input.target.management) ||
      typeof input.target.eggId !== 'string' ||
      !version(input.target.engine)
    )
      softwareError('SOFTWARE_INVALID_REQUEST');
    const [view, service] = await Promise.all([
      this.views.get(id, ownerId, actorId),
      this.views.service(id, ownerId, 'service:software:manage'),
    ]);
    if (!view.storageReady) softwareError('SOFTWARE_MIGRATION_REQUIRED');
    if (
      !view.installed ||
      !view.canManage ||
      !view.agentReady ||
      (view.active && input.action !== 'RESTORE')
    )
      softwareError('SOFTWARE_UNAVAILABLE');
    // A caller can bypass the selector; enforce the new installer capability before planning.
    if (
      ['quilt', 'folia', 'canvas', 'arclight', 'spongevanilla'].includes(
        input.target.engine,
      ) &&
      !view.engines.some(
        (engine) => engine.id === input.target.engine && engine.available,
      )
    )
      softwareError('SOFTWARE_INSTALLER_UNAVAILABLE');
    if (service.updatedAt.toISOString() !== input.expectedUpdatedAt)
      throw new ConflictException('SOFTWARE_REVISION_CHANGED');
    const installed = await this.db.job.findFirst({
      where: {
        serviceId: id,
        type: { in: ['INSTALL', 'START', 'RESTART'] },
        status: 'COMPLETED',
        installConfig: { not: Prisma.DbNull },
      },
      orderBy: { createdAt: 'desc' },
    });
    const configured = await this.db.serviceSoftwareConfiguration.findUnique({
      where: { serviceId: id },
    });
    let before: ServiceInstallPayloadV2;
    if (
      configured &&
      object(configured.runtime) &&
      object(configured.runtime.payload)
    )
      before = configured.runtime.payload as unknown as ServiceInstallPayloadV2;
    else {
      if (!installed) softwareError('SOFTWARE_INSTALLED_SNAPSHOT_REQUIRED');
      const mapped = mapServiceInstallPayload(
        { ...installed, type: 'INSTALL' },
        service.nodeId!,
      );
      if (mapped.formatVersion !== 2)
        softwareError('SOFTWARE_CONTRACT_REQUIRED');
      before = mapped;
    }
    before = {
      ...before,
      serviceId: id,
      nodeId: service.nodeId!,
      jobId: 'software-before',
    };
    if (!isServiceInstallPayloadV2(before))
      softwareError('SOFTWARE_INSTALLED_SNAPSHOT_REQUIRED');
    const keepsData = input.action !== 'RESET';
    let payload = structuredClone(before),
      artifact: SoftwarePlan['artifact'] = null;
    let target = { ...input.target };
    const warnings: string[] = [];
    if (input.action === 'RESTORE') {
      if (typeof input.restoreOperationId !== 'string')
        softwareError('SOFTWARE_BACKUP_REQUIRED');
      const restore = await this.db.serviceSoftwareOperation.findFirst({
        where: {
          id: input.restoreOperationId,
          serviceId: id,
          status: { in: ['COMPLETED', 'FAILED', 'UNKNOWN'] },
          backupId: { not: null },
        },
      });
      if (
        !restore ||
        !object(restore.before) ||
        !object(restore.before.selection) ||
        !object(restore.plan)
      )
        softwareError('SOFTWARE_BACKUP_REQUIRED');
      const previousPlan = restore.plan as unknown as SoftwarePlan;
      payload = structuredClone(previousPlan.before);
      if (payload.nodeId !== service.nodeId)
        softwareError('SOFTWARE_BACKUP_NODE_CHANGED');
      // Restore files and software while retaining the current resource and network assignments.
      payload.resources = {
        memoryMb: service.memoryMb!,
        cpuPercent: service.cpuPercent!,
        diskMb: service.diskMb!,
      };
      const currentBindings = await serviceNetworkSnapshot(
        this.db,
        service,
        service.egg!.manifest as unknown as EggManifest,
      );
      payload.network =
        !['minecraft', 'steam'].includes(payload.project.kind ?? '') &&
        currentBindings.length
          ? currentBindings
          : undefined;
      payload.project = {
        ...payload.project,
        ...(service.portAllocation
          ? {
              hostPort: service.portAllocation.hostPort,
              hostIp:
                service.portAllocation.bindIp === '0.0.0.0'
                  ? undefined
                  : service.portAllocation.bindIp,
            }
          : {}),
      };
      target = restore.before.selection as unknown as typeof target;
      warnings.push('SOFTWARE_RESTORE_ALL_DATA');
    } else if (input.action === 'ADOPT') {
      if (
        view.identity.family !== 'minecraft' ||
        input.startAfter ||
        target.management !== 'CUSTOM' ||
        target.eggId !== service.eggId
      )
        softwareError('SOFTWARE_CUSTOM_INVALID');
      warnings.push('SOFTWARE_CUSTOM_DECLARATION');
    } else {
      if (target.management === 'CUSTOM')
        softwareError('SOFTWARE_SELECT_MANAGED_TARGET');
      const egg = await this.db.egg.findFirst({
        where: {
          id: target.eggId,
          isEnabled: true,
          repository: { status: 'ENABLED' },
        },
      });
      const manifest = egg?.manifest as unknown as EggManifest | null;
      if (egg) {
        const checked = validateEggManifest(egg.manifest);
        if (checked.key !== egg.key || checked.version !== egg.version)
          softwareError('SOFTWARE_EGG_INCOMPATIBLE');
      }
      if (
        !egg ||
        !manifest ||
        manifest.category !== service.category.key ||
        softwareFamily(manifest) !== view.identity.family ||
        (view.identity.family === 'minecraft' &&
          manifest.catalog?.minecraft?.engine !== undefined &&
          manifest.catalog.minecraft.engine !== target.engine) ||
        (view.identity.family !== 'minecraft' &&
          eggEngine(egg.key, manifest) !== target.engine)
      )
        softwareError('SOFTWARE_EGG_INCOMPATIBLE');
      if (view.identity.family !== 'minecraft') {
        // Reinstallation of application sources uses the existing immutable recipe.
        if (egg.id !== service.eggId || input.action === 'CHANGE')
          softwareError('SOFTWARE_ENGINE_UNSUPPORTED');
        payload = before;
        if (input.action === 'RESET' && payload.project.kind === 'files') {
          if (input.startAfter)
            softwareError('SOFTWARE_EMPTY_START_UNAVAILABLE');
          warnings.push('SOFTWARE_RESET_EMPTY_FILES');
        }
      } else {
        if (
          (service.memoryMb ?? 0) <
            (['canvas', 'arclight'].includes(target.engine)
              ? 4096
              : target.engine === 'spongevanilla'
                ? 2048
                : 1024) ||
          (service.diskMb ?? 0) < 1024
        )
          softwareError('SOFTWARE_RESOURCES_REQUIRED');
        if (
          !executableEngines.has(target.engine) ||
          !target.gameVersion ||
          !manifest.catalog?.minecraft
        )
          softwareError('SOFTWARE_ENGINE_UNSUPPORTED');
        try {
          validateSoftwareTransition(
            view.identity.detectedEngine ?? view.identity.engine,
            target.engine,
            input.action,
            keepsData,
          );
        } catch (error) {
          softwareError(
            error instanceof Error
              ? error.message
              : 'SOFTWARE_MIGRATION_UNSUPPORTED',
          );
        }
        if (
          keepsData &&
          view.identity.gameVersion &&
          target.gameVersion !== view.identity.gameVersion
        )
          warnings.push('SOFTWARE_WORLD_VERSION_CHANGE');
        if (
          ['forge', 'neoforge', 'spigot'].includes(target.engine) &&
          manifest.catalog.minecraft.engine !== target.engine
        )
          softwareError('SOFTWARE_EGG_INCOMPATIBLE');
        const game = await this.versions.resolve(
          target.gameVersion,
          manifest.catalog.minecraft.versions,
        );
        if (![8, 16, 17, 21, 25].includes(game.javaMajor))
          softwareError('SOFTWARE_JAVA_UNSUPPORTED');
        if (
          !service.portAllocation ||
          service.portAllocation.nodeId !== service.nodeId
        )
          softwareError('SOFTWARE_NETWORK_REQUIRED');
        artifact = await this.provider.resolve(
          target.engine,
          game.version,
          target.engineVersion,
        );
        assertArclightProfileTransition(
          before.project.kind === 'minecraft'
            ? before.project.softwareArtifact
            : undefined,
          artifact,
          keepsData,
        );
        target = {
          ...target,
          engineVersion: artifact?.version ?? game.version,
        };
        const source = {
          ...service,
          eggConfiguration: service.eggConfiguration
            ? {
                ...service.eggConfiguration,
                runtimeVersion: String(game.javaMajor),
                profileId:
                  artifact?.engine === 'arclight' ? artifact.loader! : null,
              }
            : null,
        };
        const snapshot = createServiceInstallSnapshotV2(source, egg, manifest, {
          kind: 'minecraft',
          subdirectory: '.',
          version: game.version,
          url: game.url,
          sha1: game.sha1,
          bytes: game.bytes,
          javaMajor: game.javaMajor,
          hostPort: service.portAllocation.hostPort,
          eulaAccepted: true,
          ...(artifact ? { softwareArtifact: artifact } : {}),
          ...(service.portAllocation.bindIp &&
          service.portAllocation.bindIp !== '0.0.0.0'
            ? { hostIp: service.portAllocation.bindIp }
            : {}),
        });
        payload = {
          ...snapshot,
          serviceId: id,
          jobId: 'software-plan',
        };
      }
    }
    const operationId = randomUUID();
    payload.jobId = operationId;
    if (!isServiceInstallPayloadV2(payload))
      softwareError('SOFTWARE_PLAN_INVALID');
    const replaces =
      input.action === 'ADOPT'
        ? []
        : input.action === 'RESET'
          ? ['all-service-data']
          : ['managed-runtime-files'];
    const preserves =
      input.action === 'RESET'
        ? []
        : ['worlds', 'user-configuration', 'application-files', 'environment'];
    const plan: SoftwarePlan = {
      formatVersion: 1,
      input: { ...input, target },
      before,
      payload,
      artifact,
      keepsData,
      backupRequired: input.action !== 'ADOPT',
      replaces,
      preserves,
      warnings,
      ...(input.restoreOperationId
        ? { restoreOperationId: input.restoreOperationId }
        : {}),
    };
    const expiresAt = new Date(Date.now() + 10 * 60000);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      if (ownerId !== undefined)
        await resolveServiceAccess(tx, ownerId, id, 'service:software:manage');
      const current = await tx.service.findFirst({
        where: { id },
        select: { updatedAt: true, nodeId: true, installStatus: true },
      });
      if (
        !current ||
        current.updatedAt.toISOString() !== input.expectedUpdatedAt ||
        current.nodeId !== service.nodeId ||
        current.installStatus !== 'INSTALLED'
      )
        throw new ConflictException('SOFTWARE_REVISION_CHANGED');
      await tx.serviceSoftwareOperation.create({
        data: {
          id: operationId,
          serviceId: id,
          actorId,
          action: input.action,
          expectedRevision: current.updatedAt,
          target: softwareJson(target),
          plan: softwareJson(plan),
          before: softwareJson({
            selection: {
              eggId: service.eggId,
              engine: view.identity.engine,
              gameVersion: view.identity.gameVersion,
              engineVersion: view.identity.engineVersion,
              management: view.identity.management,
            },
            configuration: configured,
          }),
          expiresAt,
        },
      });
    });
    return {
      id: operationId,
      expiresAt: expiresAt.toISOString(),
      action: input.action,
      target,
      startAfter: input.startAfter,
      keepsData,
      backupRequired: plan.backupRequired,
      estimatedBackupBytes: null,
      ...(payload.project.kind === 'minecraft' &&
      !['ADOPT', 'RESTORE'].includes(input.action)
        ? {
            download: {
              url: artifact?.url ?? payload.project.url,
              checksum:
                artifact?.sha256 ?? (artifact ? null : payload.project.sha1),
              bytes:
                artifact?.bytes ?? (artifact ? null : payload.project.bytes),
              javaMajor: payload.project.javaMajor,
            },
          }
        : {}),
      warnings,
      replaces,
      preserves,
    };
  }
}
