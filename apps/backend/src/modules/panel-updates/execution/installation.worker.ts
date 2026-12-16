import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Prisma, type SystemTask } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PanelUpdateOperation, PanelUpdatePlan } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PanelBackupStore } from '@/modules/system-settings/backups/panel-backup.store';
import { PanelUpdateHostChannel, hostProtocol } from './host-channel';
import { PanelUpdateLock } from './update-lock';
import { updateSnapshot, assertUpdateIdle } from './update-preflight';
import { PanelInstallationRepository } from './installation.repository';
import { PanelReleasesService } from '../panel-releases.service';
import { PANEL_BUILD } from '../panel-build';
import { updateEvents, updatePresentation } from './update-presentation';

const active = ['UPDATE_PENDING', 'UPDATE_RUNNING', 'UPDATE_UNKNOWN'];
const terminal = new Set([
  'PLANNED',
  'DOWNLOADED',
  'SUCCEEDED',
  'FAILED',
  'ROLLED_BACK',
  'RECOVERY_REQUIRED',
]);
const json = (value: unknown) => value as Prisma.InputJsonObject;
/** Coordinate persisted tasks with the independent host updater, which survives backend replacement. */
@Injectable()
export class PanelInstallationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PanelInstallationWorker.name);
  private readonly owner = randomUUID();
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private coordination?: Promise<void>;
  private operation?: Promise<void>;
  private lastAutomatic = 0;
  private readonly abort = new AbortController();
  constructor(
    private readonly prisma: PrismaService,
    private readonly channel: PanelUpdateHostChannel,
    private readonly configuration: ConfigurationRepository,
    private readonly backups: PanelBackupStore,
    private readonly lock: PanelUpdateLock,
    private readonly operations: PanelInstallationRepository,
    private readonly releases: PanelReleasesService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 2000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    this.stopped = true;
    this.abort.abort();
    if (this.timer) clearInterval(this.timer);
    await this.coordination;
    await this.operation;
  }
  tick() {
    if (this.stopped || this.coordination || !this.channel.configured())
      return this.coordination ?? Promise.resolve();
    this.coordination = this.coordinate()
      .catch(() =>
        this.logger.warn(
          'Panel update coordination deferred; no installation command is replayed.',
        ),
      )
      .finally(() => {
        this.coordination = undefined;
      });
    return this.coordination;
  }
  private async coordinate() {
    const row = await this.prisma.systemTask.findFirst({
      where: { kind: 'PANEL_UPDATE', status: { in: active } },
      orderBy: { createdAt: 'asc' },
    });
    if (row) {
      // Reconcile host evidence first after a restart; an expired lease must never replay an install.
      const state = this.channel.state(row.id);
      if (state) await this.reconcile(row, state);
      else if (
        row.status === 'UPDATE_RUNNING' &&
        !this.operation &&
        row.leaseUntil &&
        row.leaseUntil.getTime() < Date.now()
      ) {
        await this.prisma.systemTask.updateMany({
          where: {
            id: row.id,
            status: 'UPDATE_RUNNING',
            leaseUntil: { lt: new Date() },
          },
          data: {
            status: 'UPDATE_UNKNOWN',
            errorCode: 'UPDATE_OUTCOME_UNKNOWN',
          },
        });
      }
      if (
        row.status === 'UPDATE_PENDING' &&
        !this.operation &&
        this.channel.status().available
      ) {
        const claimed = await this.prisma.systemTask.updateMany({
          where: { id: row.id, status: 'UPDATE_PENDING' },
          data: {
            status: 'UPDATE_RUNNING',
            workerId: this.owner,
            startedAt: new Date(),
            leaseUntil: new Date(Date.now() + 60000),
          },
        });
        if (claimed.count) {
          this.lock.clear();
          this.operation = this.dispatch(row).finally(() => {
            this.operation = undefined;
          });
        }
      }
      return;
    }
    if (Date.now() - this.lastAutomatic >= 60000) {
      this.lastAutomatic = Date.now();
      await this.automatic();
    }
  }
  private async dispatch(row: SystemTask) {
    const data = row.payload as Record<string, unknown>,
      operation = data.operation as PanelUpdateOperation,
      version = String(data.version);
    let sending = false;
    let presentation: Record<string, unknown> = {};
    const heartbeat = setInterval(() => {
      void this.prisma.systemTask
        .updateMany({
          where: { id: row.id, status: 'UPDATE_RUNNING', workerId: this.owner },
          data: { leaseUntil: new Date(Date.now() + 60000) },
        })
        .catch(() => undefined);
    }, 15000);
    heartbeat.unref();
    try {
      const policy = (await this.configuration.read('updates')).value;
      if (
        (policy.channel === 'stable' && version.includes('-')) ||
        policy.ignoredVersions.includes(version) ||
        (policy.pinnedVersion && version !== policy.pinnedVersion)
      )
        throw Error('UPDATE_POLICY_BLOCKED');
      const snapshot =
        operation === 'DOWNLOAD'
          ? undefined
          : await updateSnapshot(this.prisma, version);
      if (snapshot && !snapshot.compatibilityReady)
        throw Error('UPDATE_PLUGIN_COMPATIBILITY_REQUIRED');
      const request: Record<string, unknown> = {
        ...data,
        ...(snapshot ? { snapshot } : {}),
      };
      if (operation === 'INSTALL') {
        const plan = await this.operations.plan(
          String(data.planId),
          String(data.planHash),
        );
        presentation = {
          previousVersion: plan.previousVersion,
          pendingMigrations: plan.pendingMigrations.length,
          completedStages: ['download', 'verify'],
          events: [{ phase: 'BACKUP', at: Date.now(), level: 'info' }],
        };
        await new Promise((resolve) => setTimeout(resolve, 1200));
        await assertUpdateIdle(this.prisma);
        request.backup = await this.backup(row, presentation);
        presentation = {
          ...presentation,
          completedStages: ['download', 'verify', 'backup'],
          events: [
            ...updateEvents(presentation.events),
            { phase: 'BACKUP', at: Date.now(), level: 'success' },
          ],
        };
      }
      if (this.stopped) throw Error('UPDATE_INTERRUPTED');
      await this.prisma.systemTask.update({
        where: { id: row.id },
        data: {
          result: json({
            ...presentation,
            phase: 'DISPATCHING',
            progress: operation === 'INSTALL' ? Math.floor((3 / 7) * 100) : 0,
          }),
        },
      });
      sending = true;
      this.channel.send(row.id, operation, version, request);
    } catch (error) {
      const code =
        error instanceof Error && /^[A-Z][A-Z0-9_]{1,99}$/.test(error.message)
          ? error.message
          : 'UPDATE_FAILED';
      await this.prisma.systemTask.updateMany({
        where: { id: row.id, status: 'UPDATE_RUNNING', workerId: this.owner },
        data: {
          status: sending ? 'UPDATE_UNKNOWN' : 'UPDATE_FAILED',
          errorCode: code,
          finishedAt: sending ? null : new Date(),
          result: json({
            phase: sending ? 'RECOVERY_REQUIRED' : 'FAILED',
            progress: 100,
          }),
        },
      });
      this.lock.clear();
    } finally {
      clearInterval(heartbeat);
    }
  }
  private async backup(
    row: SystemTask,
    presentation: Record<string, unknown> = {},
  ) {
    if (!(await this.backups.readiness()).ready)
      throw Error('BACKUP_CONFIGURATION_REQUIRED');
    const policy = (await this.configuration.read('backups')).value;
    const backupId = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847203, 1)::text`;
      if (
        await tx.systemTask.count({
          where: {
            kind: 'PANEL_BACKUP',
            status: { in: ['PENDING', 'RUNNING'] },
          },
        })
      )
        throw Error('BACKUP_ALREADY_ACTIVE');
      const count = await tx.systemTask.count({
        where: {
          kind: 'PANEL_BACKUP',
          status: 'SUCCEEDED',
          NOT: { result: { path: ['deleted'], equals: true } },
          payload: { path: ['source'], equals: 'manual' },
        },
      });
      if (count >= policy.manualRetentionCount)
        throw Error('BACKUP_MANUAL_LIMIT');
      await tx.systemTask.create({
        data: {
          id: backupId,
          kind: 'PANEL_BACKUP',
          status: 'RUNNING',
          actorId: row.actorId,
          actorName: row.actorName,
          payload: { source: 'manual', updateId: row.id },
          startedAt: new Date(),
        },
      });
    });
    try {
      await this.prisma.systemTask.update({
        where: { id: row.id },
        data: {
          result: json({ ...presentation, phase: 'BACKUP', progress: 28 }),
        },
      });
      const backup = await this.backups.create(
        backupId,
        true,
        this.abort.signal,
        policy.storageLimitMb,
      );
      await this.backups.verify(backup.id, backup.sha256);
      await this.prisma.systemTask.update({
        where: { id: backupId },
        data: {
          status: 'SUCCEEDED',
          result: json({ ...backup, verifiedAt: new Date().toISOString() }),
          finishedAt: new Date(),
        },
      });
      return { id: backup.id, sha256: backup.sha256, verified: true };
    } catch (error) {
      await this.prisma.systemTask.update({
        where: { id: backupId },
        data: {
          status: 'FAILED',
          errorCode: 'UPDATE_BACKUP_FAILED',
          finishedAt: new Date(),
        },
      });
      throw error;
    }
  }
  private async reconcile(row: SystemTask, state: Record<string, unknown>) {
    if (
      state.version !== (row.payload as Record<string, unknown>).version ||
      state.operation !== (row.payload as Record<string, unknown>).operation ||
      typeof state.phase !== 'string' ||
      !hostProtocol().phases.includes(state.phase) ||
      typeof state.progress !== 'number' ||
      state.progress < 0 ||
      state.progress > 100
    )
      throw Error('UPDATER_MESSAGE_INVALID');
    const done = terminal.has(state.phase),
      success = ['PLANNED', 'DOWNLOADED', 'SUCCEEDED'].includes(state.phase);
    const old = (row.result ?? {}) as Record<string, unknown>;
    const publicState = updatePresentation(
      { ...state, outcome: state.result },
      String(state.version),
    );
    if (
      // Installation is successful only when the host supplies verified post-restart health evidence.
      state.operation === 'INSTALL' &&
      state.phase === 'SUCCEEDED' &&
      !publicState.healthVerified
    )
      throw Error('UPDATE_HEALTH_PROOF_REQUIRED');
    const eventMap = new Map(
      [...updateEvents(old.events), ...updateEvents(state.events)].map(
        (event) => [`${event.at}:${event.phase}:${event.level}`, event],
      ),
    );
    const completedStages = [
      ...new Set([
        ...(updatePresentation(old, String(state.version)).completedStages ??
          []),
        ...(publicState.completedStages ?? []),
      ]),
    ];
    const result = {
      ...publicState,
      previousVersion:
        publicState.previousVersion ??
        old.previousVersion ??
        (row.payload as Record<string, unknown>).previousVersion,
      pendingMigrations:
        publicState.pendingMigrations ??
        old.pendingMigrations ??
        (row.payload as Record<string, unknown>).pendingMigrations,
      events: [...eventMap.values()].sort((a, b) => a.at - b.at).slice(-80),
      completedStages,
      updatedAt: state.updatedAt,
      hostRevision: state.revision ?? 0,
      phase: state.phase,
      progress:
        state.operation === 'INSTALL' && !publicState.healthVerified
          ? Math.min(
              99,
              Math.max(
                Number(old.progress ?? 0),
                Math.floor((completedStages.length / 7) * 100),
              ),
            )
          : state.progress,
      ...(state.phase === 'PLANNED'
        ? { plan: state.result }
        : { outcome: state.result ?? null }),
    };
    const status =
      state.phase === 'RECOVERY_REQUIRED'
        ? 'UPDATE_UNKNOWN'
        : done
          ? success
            ? 'UPDATE_DONE'
            : 'UPDATE_FAILED'
          : 'UPDATE_RUNNING';
    if (
      (row.result as Record<string, unknown> | null)?.phase === state.phase &&
      row.status === status &&
      Number(state.revision ?? 0) <= Number(old.hostRevision ?? 0)
    )
      return;
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.systemTask.updateMany({
        where: { id: row.id, status: { in: active } },
        data: {
          status,
          result: json(result),
          errorCode: typeof state.error === 'string' ? state.error : null,
          finishedAt: done && status !== 'UPDATE_UNKNOWN' ? new Date() : null,
        },
      });
      if (done && changed.count)
        await tx.adminAuditLog.create({
          data: {
            actorId: row.actorId,
            action: 'PANEL_UPDATE_FINISHED',
            targetType: 'PANEL_SETTING',
            targetId: row.id,
            metadata: json({ phase: state.phase, version: state.version }),
          },
        });
    });
    this.lock.clear();
  }
  private async automatic() {
    if (
      !this.channel.status().available ||
      PANEL_BUILD.channel === 'development'
    )
      return;
    const policy = (await this.configuration.read('updates')).value;
    if (!policy.automaticDownload) return;
    const release = await this.releases.get();
    if (!release.updateAvailable || !release.latest) return;
    const version = release.latest.version;
    const tasks = await this.prisma.systemTask.findMany({
      where: {
        kind: 'PANEL_UPDATE',
        payload: { path: ['version'], equals: version },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    if (
      tasks.some(
        (task) =>
          task.status === 'UPDATE_FAILED' || task.status === 'UPDATE_UNKNOWN',
      )
    )
      return;
    const data = (task: SystemTask) => task.payload as Record<string, unknown>;
    if (
      !tasks.some(
        (task) =>
          data(task).operation === 'DOWNLOAD' && task.status === 'UPDATE_DONE',
      )
    ) {
      await this.operations.enqueue(
        'DOWNLOAD',
        version,
        { automatic: true },
        undefined,
        `panel-update:download:${version}`,
      );
      return;
    }
    if (
      !policy.automaticInstall ||
      version.includes('-') ||
      !hostProtocol().inWindow(policy) ||
      PANEL_BUILD.version.includes('-')
    )
      return;
    const old = PANEL_BUILD.version.split('.').map(Number),
      next = version.split('.').map(Number);
    if (
      old[0] !== next[0] ||
      (policy.automaticScope === 'patch' && old[1] !== next[1])
    )
      return;
    const planTask = tasks.find(
      (task) =>
        data(task).operation === 'PLAN' && task.status === 'UPDATE_DONE',
    );
    const plan = (planTask?.result as Record<string, unknown> | undefined)
      ?.plan as PanelUpdatePlan | undefined;
    // Automatic policy does not grant consent for schema changes; those require a reviewed manual plan.
    if (plan?.pendingMigrations.length) return;
    if (!plan || plan.expiresAt < Date.now()) {
      await this.operations.enqueue(
        'PLAN',
        version,
        { automatic: true },
        undefined,
        `panel-update:plan:${version}:${Math.floor(Date.now() / 600000)}`,
      );
      return;
    }
    await this.operations.enqueue(
      'INSTALL',
      version,
      {
        automatic: true,
        planId: plan.id,
        planHash: plan.planHash,
        approveMigrations: false,
      },
      undefined,
      `panel-update:install:${version}`,
    );
  }
}
