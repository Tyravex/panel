import {
  Injectable,
  Optional,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ServiceDatabasesService } from '../service-databases.service';
import { DatabaseWorkspaceService } from './database-workspace.service';
import {
  nextDatabaseBackup,
  taskPermissions,
  type DatabaseTaskRecord,
  type DatabaseBackupRecord,
} from './database-workspace.contract';
import type { DatabaseRecord } from '../database-records';

@Injectable()
export class DatabaseOperationWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;
  private nextCleanup = 0;
  private schemaReady = false;
  private nextSchemaProbe = 0;
  private abort = new AbortController();
  constructor(
    private readonly workspace: DatabaseWorkspaceService,
    @Optional() private readonly databases?: ServiceDatabasesService,
  ) {}
  onModuleInit() {
    if (process.env.SERVICE_DATABASE_WORKER_ENABLED === 'false') return;
    this.timer = setInterval(() => {
      if (!this.pending)
        this.pending = this.tick()
          .catch(() => undefined)
          .finally(() => {
            this.pending = undefined;
          });
    }, 3000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.abort.abort();
    await this.pending;
  }
  async tick() {
    // An additive migration can activate an already-running backend without losing queued work.
    if (!this.schemaReady) {
      if (Date.now() < this.nextSchemaProbe) return;
      this.nextSchemaProbe = Date.now() + 30000;
      this.schemaReady = await this.workspace.ready();
      if (!this.schemaReady) return;
    }
    const { db } = this.workspace;
    // A restart never repeats a potentially destructive native import.
    await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "status"='UNKNOWN',"phase"='RECOVERY_REQUIRED',"errorCode"='DATABASE_OUTCOME_UNKNOWN' WHERE "status"='RUNNING' AND "heartbeatAt"<now()-interval '15 minutes'`;
    await this.schedules();
    if (this.abort.signal.aborted) return;
    const [job] = await db.$queryRaw<
      DatabaseTaskRecord[]
    >`UPDATE "ServiceDatabaseOperation" SET "status"='RUNNING',"phase"='PREPARING',"heartbeatAt"=now() WHERE "id"=(SELECT "id" FROM "ServiceDatabaseOperation" WHERE "status"='QUEUED' ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1) AND "status"='QUEUED' RETURNING *`;
    if (!job) {
      if (Date.now() >= this.nextCleanup) {
        this.nextCleanup = Date.now() + 3600000;
        await this.workspace.archives.discardOldUnreferenced(async (id) => {
          const [row] = await db.$queryRaw<
            Array<{ exists: boolean }>
          >`SELECT EXISTS(SELECT 1 FROM "ServiceDatabaseBackup" WHERE "id"=${id}) AS exists`;
          return row.exists;
        });
      }
      return;
    }
    let phase = 'PREPARING';
    const heartbeat = setInterval(() => {
      void db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "heartbeatAt"=now() WHERE "id"=${job.id} AND "status"='RUNNING'`.catch(
        () => undefined,
      );
    }, 10000);
    heartbeat.unref();
    const advance = async (value: string) => {
      phase = value;
      await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "phase"=${value},"heartbeatAt"=now(),"bytes"=0 WHERE "id"=${job.id} AND "status"='RUNNING'`;
    };
    let lastProgress = 0;
    const progress = (bytes: number) => {
      if (Date.now() - lastProgress < 1000) return;
      lastProgress = Date.now();
      void db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "bytes"=${bytes},"heartbeatAt"=now() WHERE "id"=${job.id} AND "status"='RUNNING'`.catch(
        () => undefined,
      );
    };
    const check = async () => {
      const state = await this.workspace.access(
        job.actorId,
        job.serviceId,
        job.databaseId,
        taskPermissions[job.kind],
        job.administrative,
      );
      if (state.access.ownerId !== job.ownerId)
        throw new Error('DATABASE_ACTOR_CHANGED');
      if (job.kind === 'CLONE') {
        await this.workspace.access(
          job.actorId,
          job.serviceId,
          job.databaseId,
          'service:databases:manage',
          job.administrative,
        );
        const source = await this.workspace.backup(
          job.databaseId,
          job.input.backupId!,
        );
        if (source.origin === 'upload')
          await this.workspace.access(
            job.actorId,
            job.serviceId,
            job.databaseId,
            'service:databases:import',
            job.administrative,
          );
      }
      if (this.abort.signal.aborted)
        throw new Error('DATABASE_OPERATION_INTERRUPTED');
      return state.record;
    };
    try {
      let record = await check();
      const sourceName = record.databaseName;
      let accountId = job.input.userId;
      if (job.kind === 'CLONE') {
        const backup = await this.workspace.backup(
          job.databaseId,
          job.input.backupId!,
        );
        const verified = await this.workspace.archives.verified(
          job.databaseId,
          backup,
        );
        await this.workspace.archives.removeTemporary(verified);
        if (!this.databases) throw new Error('DATABASE_OPERATION_FAILED');
        await advance('PROVISIONING');
        await check();
        const destination = await this.databases.create(
          job.actorId,
          job.serviceId,
          { name: job.input.name!, hostId: job.input.hostId! },
          job.administrative,
          job.id,
        );
        job.input.destinationId = destination.id;
        await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "input"=${JSON.stringify(job.input)}::jsonb WHERE "id"=${job.id} AND "status"='RUNNING'`;
        const user = await this.databases.createUser(
          job.actorId,
          job.serviceId,
          destination.id,
          'admin',
          job.administrative,
          job.id,
        );
        accountId = user.id;
        job.input.destinationUserId = user.id;
        await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "input"=${JSON.stringify(job.input)}::jsonb WHERE "id"=${job.id} AND "status"='RUNNING'`;
        record = (
          await this.workspace.access(
            job.actorId,
            job.serviceId,
            destination.id,
            'service:databases:manage',
            job.administrative,
          )
        ).record;
      }
      const target = await this.workspace.tenant(
        record,
        accountId,
        job.kind === 'RESTORE' || job.kind === 'IMPORT' || job.kind === 'CLONE',
      );
      if (job.kind === 'CLONE') target.sourceDatabase = sourceName;
      const limits = await this.workspace.limits(job.serviceId);
      const max = limits.maxBytes - Number(limits.usedBytes);
      await advance('CREATING_BACKUP');
      const temporary = await this.workspace.archives.temporary();
      try {
        await check();
        const copied = await this.workspace.tools.run(
          target,
          false,
          temporary,
          progress,
          max,
          this.abort.signal,
        );
        await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "bytes"=${copied} WHERE "id"=${job.id} AND "status"='RUNNING'`;
        await check();
        const safety = await this.workspace.save(
          record,
          temporary,
          job.input.origin ?? 'manual',
        );
        // Verify the stored encrypted archive before declaring a backup or starting any mutation.
        const verified = await this.workspace.archives.verified(
          record.id,
          safety,
        );
        await this.workspace.archives.removeTemporary(verified);
        if (
          job.kind === 'RESTORE' ||
          job.kind === 'IMPORT' ||
          job.kind === 'CLONE'
        ) {
          const backup = await this.workspace.backup(
            job.databaseId,
            job.input.backupId!,
          );
          const source = await this.workspace.archives.verified(
            job.databaseId,
            backup,
          );
          try {
            await check();
            await advance('RESTORING');
            await this.workspace.tools.run(
              target,
              true,
              source,
              progress,
              undefined,
              this.abort.signal,
            );
            await check();
            // A successful client exit is followed by a fresh authenticated connection to the target.
            const { DatabaseBrowser } =
              await import('../browser/database-browser');
            await new DatabaseBrowser().objects(target);
          } finally {
            await this.workspace.archives.removeTemporary(source);
          }
        }
      } finally {
        await this.workspace.archives.removeTemporary(temporary);
      }
      await check();
      if (job.input.origin === 'scheduled')
        await this.retention(record, job.input.keep ?? limits.automaticLimit);
      await this.workspace.audit(
        db,
        job.actorId,
        job.serviceId,
        job.databaseId,
        'SERVICE_DATABASE_OPERATION_COMPLETED',
        job.id,
      );
      await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "status"='COMPLETED',"phase"='COMPLETED',"finishedAt"=now(),"heartbeatAt"=now() WHERE "id"=${job.id} AND "status"='RUNNING'`;
    } catch (error) {
      const unknown =
        phase === 'RESTORING' ||
        (job.kind === 'CLONE' &&
          (phase === 'PROVISIONING' || !!job.input.destinationId));
      const status = unknown ? 'UNKNOWN' : 'FAILED';
      const reason =
        error instanceof Error && /^DATABASE_[A-Z_]+$/.test(error.message)
          ? error.message
          : 'DATABASE_OPERATION_FAILED';
      await db.$executeRaw`UPDATE "ServiceDatabaseOperation" SET "status"=${status},"phase"=${unknown ? 'RECOVERY_REQUIRED' : 'FAILED'},"errorCode"=${reason},"finishedAt"=now(),"heartbeatAt"=now() WHERE "id"=${job.id} AND "status"='RUNNING'`;
      await this.workspace
        .audit(
          db,
          job.actorId,
          job.serviceId,
          job.databaseId,
          'SERVICE_DATABASE_OPERATION_FAILED',
          job.id,
        )
        .catch(() => undefined);
    } finally {
      clearInterval(heartbeat);
    }
  }
  private async retention(record: DatabaseRecord, keep: number) {
    const stale = await this.workspace.db.$queryRaw<
      DatabaseBackupRecord[]
    >`SELECT * FROM "ServiceDatabaseBackup" WHERE "databaseId"=${record.id} AND "origin"='scheduled' ORDER BY "createdAt" DESC OFFSET ${keep}`;
    for (const row of stale) {
      await this.workspace.archives.remove(row.id);
      await this.workspace.db
        .$executeRaw`DELETE FROM "ServiceDatabaseBackup" WHERE "id"=${row.id} AND "databaseId"=${record.id} AND "origin"='scheduled'`;
    }
  }
  private async schedules() {
    const due = await this.workspace.db.$queryRaw<
      Array<{
        databaseId: string;
        actorId: number;
        administrative: boolean;
        hour: number;
        minute: number;
        keep: number;
        userId: string;
        nextAt: Date;
        serviceId: string;
        databaseName: string;
      }>
    >`SELECT s.*,d."serviceId",d."databaseName" FROM "ServiceDatabaseBackupSchedule" s JOIN "ServiceDatabase" d ON d."id"=s."databaseId" WHERE s."enabled" AND s."nextAt"<=now() ORDER BY s."nextAt" LIMIT 10`;
    for (const schedule of due) {
      const next = nextDatabaseBackup(schedule.hour, schedule.minute);
      // Claim this occurrence before enqueueing; missed occurrences do not produce a retry storm.
      const changed = await this.workspace.db
        .$executeRaw`UPDATE "ServiceDatabaseBackupSchedule" SET "nextAt"=${next},"updatedAt"=now() WHERE "databaseId"=${schedule.databaseId} AND "enabled" AND "nextAt"=${schedule.nextAt}`;
      if (!changed) continue;
      try {
        await this.workspace.access(
          schedule.actorId,
          schedule.serviceId,
          schedule.databaseId,
          'service:databases:backups:manage',
          schedule.administrative,
        );
        await this.workspace.enqueue(
          schedule.actorId,
          schedule.serviceId,
          schedule.databaseId,
          schedule.administrative,
          'BACKUP',
          { userId: schedule.userId, keep: schedule.keep },
          true,
        );
      } catch {
        // The schedule occurrence still has a durable, visible outcome when access, limits or a busy service block it.
        const { randomUUID } = await import('node:crypto');
        const [service] = await this.workspace.db.$queryRaw<
          Array<{ userId: number | null }>
        >`SELECT "userId" FROM "Service" WHERE "id"=${schedule.serviceId}`;
        if (service?.userId !== null && service?.userId !== undefined)
          await this.workspace.db
            .$executeRaw`INSERT INTO "ServiceDatabaseOperation" ("id","serviceId","databaseId","actorId","administrative","ownerId","kind","status","phase","input","errorCode","finishedAt") VALUES (${randomUUID()},${schedule.serviceId},${schedule.databaseId},${schedule.actorId},${schedule.administrative},${service.userId},'BACKUP','SKIPPED','SKIPPED','{}'::jsonb,'DATABASE_SCHEDULE_SKIPPED',now())`;
      }
    }
  }
}
