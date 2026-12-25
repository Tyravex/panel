import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { DatabaseHostsService } from '../database-hosts.service';
import { DatabaseArchiveStore } from '../backups/database-archive.store';
import { DatabaseNativeTools } from '../backups/database-native-tools';
import { DatabaseAdmission } from './database-admission';
import type { DatabaseRecord } from '../database-records';
import type { DatabaseTaskKind } from '@shared/types';
import type { AccessDb } from './database-workspace.contract';
import * as database_access from './database-access';
import * as database_backup_operations from './database-backup.operations';
import * as database_task_requests from './database-task.requests';
import * as database_backup_policy from './database-backup.policy';

/** Facade shared by HTTP handlers and the durable worker; domain steps remain independently testable. */
@Injectable()
export class DatabaseWorkspaceService {
  readonly admission = new DatabaseAdmission();
  constructor(
    readonly db: PrismaService,
    readonly hosts: DatabaseHostsService,
    readonly archives: DatabaseArchiveStore,
    readonly tools: DatabaseNativeTools,
  ) {}
  ready() {
    return database_access.ready(this);
  }
  access(
    actorId: number,
    serviceId: string,
    databaseId: string,
    permission: string,
    administrative: boolean,
    db: AccessDb = this.db,
  ) {
    return database_access.access(
      this,
      actorId,
      serviceId,
      databaseId,
      permission,
      administrative,
      db,
    );
  }
  requireReady() {
    return database_access.requireReady(this);
  }
  tenant(record: DatabaseRecord, userId: string, write = false) {
    return database_access.tenant(this, record, userId, write);
  }
  limits(serviceId: string, db: AccessDb = this.db) {
    return database_access.limits(this, serviceId, db);
  }
  view(actor: number, service: string, id: string, admin: boolean) {
    return database_backup_operations.view(this, actor, service, id, admin);
  }
  browse(
    actor: number,
    service: string,
    id: string,
    admin: boolean,
    input: unknown,
  ) {
    return database_task_requests.browse(
      this,
      actor,
      service,
      id,
      admin,
      input,
    );
  }
  audit(
    db: Pick<AccessDb, 'adminAuditLog'>,
    actorId: number,
    serviceId: string,
    databaseId: string,
    action: string,
    operationId?: string,
  ) {
    return database_access.audit(
      this,
      db,
      actorId,
      serviceId,
      databaseId,
      action,
      operationId,
    );
  }
  enqueue(
    actor: number,
    service: string,
    id: string,
    admin: boolean,
    kind: DatabaseTaskKind,
    input: unknown,
    scheduled = false,
  ) {
    return database_task_requests.enqueue(
      this,
      actor,
      service,
      id,
      admin,
      kind,
      input,
      scheduled,
    );
  }
  backup(id: string, backupId: string, db: AccessDb = this.db) {
    return database_backup_operations.backup(this, id, backupId, db);
  }
  upload(
    actor: number,
    service: string,
    id: string,
    admin: boolean,
    file: Buffer,
  ) {
    return database_backup_operations.upload(
      this,
      actor,
      service,
      id,
      admin,
      file,
    );
  }
  save(
    record: DatabaseRecord,
    file: string,
    origin: string,
    db: AccessDb = this.db,
  ) {
    return database_backup_operations.save(this, record, file, origin, db);
  }
  download(
    actor: number,
    service: string,
    id: string,
    backupId: string,
    admin: boolean,
  ) {
    return database_backup_operations.download(
      this,
      actor,
      service,
      id,
      backupId,
      admin,
    );
  }
  removeBackup(
    actor: number,
    service: string,
    id: string,
    backupId: string,
    admin: boolean,
  ) {
    return database_backup_operations.removeBackup(
      this,
      actor,
      service,
      id,
      backupId,
      admin,
    );
  }
  schedule(
    actor: number,
    service: string,
    id: string,
    admin: boolean,
    input: unknown,
  ) {
    return database_backup_policy.schedule(
      this,
      actor,
      service,
      id,
      admin,
      input,
    );
  }
  policy(actor: number, service: string, id: string, input: unknown) {
    return database_backup_policy.policy(this, actor, service, id, input);
  }
}
