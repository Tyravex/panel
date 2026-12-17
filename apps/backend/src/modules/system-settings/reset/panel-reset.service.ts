import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type {
  PanelResetPlan,
  PanelResetSelection,
  PanelResetProgress,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { PanelBackupStore } from '../backups/panel-backup.store';
import { resetInventory, type ResetDb } from './reset-inventory';
import { resetSelection } from './reset-input';

export const resetHash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export interface StoredResetPlan {
  selection: PanelResetSelection;
  fingerprint: string;
  expiresAt: string;
  confirmation: string;
  receiptHash?: string;
}
export function storedResetPlan(value: unknown): StoredResetPlan {
  const plan = value as StoredResetPlan;
  if (
    !plan ||
    typeof plan.fingerprint !== 'string' ||
    !/^[a-f0-9]{64}$/.test(plan.fingerprint) ||
    !Number.isFinite(Date.parse(plan.expiresAt)) ||
    typeof plan.confirmation !== 'string'
  )
    throw new ConflictException('RESET_PLAN_INVALID');
  resetSelection(plan.selection);
  return plan;
}
export async function assertResetOwner(db: ResetDb, id: number) {
  const owner = await db.user.findFirst({
    where: { id, isActive: true, roles: { some: { role: { name: 'Owner' } } } },
    select: { id: true },
  });
  if (!owner) throw new ForbiddenException('RESET_OWNER_REQUIRED');
}
@Injectable()
export class PanelResetService {
  constructor(
    private readonly db: PrismaService,
    private readonly password: SensitiveActionsService,
    private readonly mfa: MfaService,
    private readonly backups: PanelBackupStore,
  ) {}
  async preview(actorId: number, body: unknown): Promise<PanelResetPlan> {
    await assertResetOwner(this.db, actorId);
    const schema = await this.db.$queryRaw<
      { ready: boolean }[]
    >`SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='SystemTask_kind_status_check' AND conrelid='public."SystemTask"'::regclass) AS ready`;
    if (!schema[0]?.ready)
      throw new ServiceUnavailableException('RESET_MIGRATION_REQUIRED');
    const selection = resetSelection(body);
    const inventory = await resetInventory(this.db, selection);
    if (!(await this.backups.readiness()).ready)
      inventory.blockers.push('RESET_BACKUP_REQUIRED');
    const id = randomUUID(),
      expiresAt = new Date(Date.now() + 10 * 60000).toISOString();
    const confirmation = `${selection.mode === 'full' ? 'RESET' : 'RESET SETTINGS'} ${id.slice(0, 8)}`;
    await this.db.systemTask.create({
      data: {
        id,
        kind: 'PANEL_RESET',
        status: 'RESET_READY',
        actorId,
        payload: {
          selection: { ...selection },
          fingerprint: inventory.fingerprint,
          expiresAt,
          confirmation,
        },
      },
    });
    return {
      ...selection,
      id,
      expiresAt,
      effectiveKeep: inventory.effectiveKeep,
      tables: inventory.tables,
      blockers: inventory.blockers,
      plugins: inventory.plugins.entries,
      unknownPluginSchemas: inventory.plugins.unknownSchemas,
      confirmation,
      mfaRequired: !!(
        await this.db.userMfa.findUnique({
          where: { userId: actorId },
          select: { enabledAt: true },
        })
      )?.enabledAt,
    };
  }
  async execute(actorId: number, id: string, raw: unknown) {
    await assertResetOwner(this.db, actorId);
    const body = raw as {
      confirmationPassword?: unknown;
      mfaCode?: unknown;
      confirmation?: unknown;
    };
    if (
      !body ||
      Object.keys(body).some(
        (key) =>
          !['confirmationPassword', 'mfaCode', 'confirmation'].includes(key),
      )
    )
      throw new BadRequestException('RESET_INVALID_CONFIRMATION');
    const row = await this.db.systemTask.findUnique({ where: { id } });
    if (
      !row ||
      row.kind !== 'PANEL_RESET' ||
      row.actorId !== actorId ||
      row.status !== 'RESET_READY'
    )
      throw new ConflictException('RESET_PLAN_UNAVAILABLE');
    const plan = storedResetPlan(row.payload);
    if (
      Date.parse(plan.expiresAt) <= Date.now() ||
      body.confirmation !== plan.confirmation
    )
      throw new ConflictException('RESET_PLAN_EXPIRED_OR_CONFIRMATION');
    await this.password.verifyPassword(actorId, body.confirmationPassword);
    const mfaRevision = await this.mfa.verifySensitiveAction(
      actorId,
      body.mfaCode,
    );
    const receipt = randomBytes(32).toString('base64url');
    await this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847210, 1)::text`;
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${actorId})::text`;
        await assertResetOwner(tx, actorId);
        const factor = await tx.userMfa.findUnique({
          where: { userId: actorId },
        });
        if (
          factor?.enabledAt &&
          factor.updatedAt.getTime() !== mfaRevision?.getTime()
        )
          throw new BadRequestException('MFA_CODE_INVALID');
        if (Date.parse(plan.expiresAt) <= Date.now())
          throw new ConflictException('RESET_PLAN_EXPIRED_OR_CONFIRMATION');
        if (
          await tx.systemTask.count({
            where: {
              kind: 'PANEL_RESET',
              status: { in: ['RESET_RUNNING', 'RESET_DB_DONE'] },
            },
          })
        )
          throw new ConflictException('RESET_ALREADY_ACTIVE');
        const current = await resetInventory(tx, plan.selection);
        if (current.blockers.length)
          throw new ConflictException(current.blockers[0]);
        if (current.fingerprint !== plan.fingerprint)
          throw new ConflictException('RESET_PLAN_CHANGED');
        const updated = await tx.systemTask.updateMany({
          where: { id, actorId, status: 'RESET_READY' },
          data: {
            status: 'RESET_RUNNING',
            startedAt: new Date(),
            payload: {
              ...plan,
              selection: { ...plan.selection },
              receiptHash: resetHash(receipt),
            },
            result: { phase: 'STOPPING' },
          },
        });
        if (updated.count !== 1)
          throw new ConflictException('RESET_PLAN_UNAVAILABLE');
      },
      { timeout: 30000 },
    );
    return { id, receipt };
  }
}

export async function resetProgress(
  db: ResetDb,
  id: string,
  receipt: unknown,
): Promise<PanelResetProgress> {
  if (
    typeof receipt !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(receipt) ||
    !/^[a-f0-9-]{36}$/.test(id)
  )
    throw new NotFoundException();
  const row = await db.systemTask.findUnique({ where: { id } });
  if (!row || row.kind !== 'PANEL_RESET') throw new NotFoundException();
  const plan = storedResetPlan(row.payload);
  if (
    !plan.receiptHash ||
    !/^[a-f0-9]{64}$/.test(plan.receiptHash) ||
    !timingSafeEqual(
      Buffer.from(plan.receiptHash, 'hex'),
      Buffer.from(resetHash(receipt), 'hex'),
    )
  )
    throw new NotFoundException();
  const result = row.result as { phase?: string; backupId?: string } | null;
  return {
    id,
    mode: plan.selection.mode,
    status: row.status as PanelResetProgress['status'],
    phase: result?.phase ?? 'STOPPING',
    ...(row.errorCode ? { errorCode: row.errorCode } : {}),
    ...(result?.backupId ? { backupId: result.backupId } : {}),
  };
}
