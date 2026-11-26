import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { AdminAuditService } from '../admin-audit.service';
import { AuditRetentionService } from '../retention/audit-retention.service';

const databaseUrl = requireIntegrationDatabase();
describe('Audit PostgreSQL snapshots, redaction, filters and retention', () => {
  let db: PrismaService;
  let audit: AdminAuditService;
  let retention: AuditRetentionService;
  const users: number[] = [],
    logs: string[] = [];
  const previousDatabase = process.env.DATABASE_URL;
  let actorId: number;
  let targetId: number;
  let ownsSettings = false;
  const suffix = randomUUID().replaceAll('-', '');
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    db = new PrismaService();
    await db.$connect();
    if (await db.auditSettings.findUnique({ where: { id: 1 } }))
      throw new Error('Refusing to replace pre-existing audit settings.');
    for (const name of ['actor', 'target']) {
      const user = await db.user.create({
        data: {
          username: `audit_${name}_${suffix}`,
          email: `${name}_${suffix}@test.invalid`,
          password: 'test-only',
        },
      });
      users.push(user.id);
    }
    [actorId, targetId] = users;
    audit = new AdminAuditService(db);
    retention = new AuditRetentionService(db);
  });
  afterAll(async () => {
    try {
      if (db) {
        await db.adminAuditLog.deleteMany({
          where: {
            OR: [
              { id: { in: logs } },
              { actorId: { in: users } },
              ...users.map((id) => ({
                actorSnapshot: { path: ['id'], equals: id },
              })),
            ],
          },
        });
        if (ownsSettings)
          await db.auditSettings.deleteMany({ where: { id: 1 } });
        await db.user.deleteMany({ where: { id: { in: users } } });
        await db.$disconnect();
      }
    } finally {
      if (previousDatabase === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabase;
    }
  });
  it('captures immutable names and redacts credentials for direct transactional producers', async () => {
    const entry = await db.$transaction((tx) =>
      tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'USER_UPDATED',
          targetType: 'USER',
          targetId: String(targetId),
          metadata: {
            previous: { password: 'sensitive-password', name: 'Before' },
            next: { name: 'After' },
            config: [{ TOKEN: 'sensitive-token' }],
            repository: 'https://user:password@example.org/repo',
          },
        },
      }),
    );
    logs.push(entry.id);
    expect(entry.actorSnapshot).toMatchObject({
      id: actorId,
      username: `audit_actor_${suffix}`,
    });
    expect(entry.targetSnapshot).toMatchObject({
      name: `audit_target_${suffix}`,
    });
    expect(JSON.stringify(entry.metadata)).not.toMatch(
      /sensitive-password|sensitive-token|user:password/,
    );
    await db.user.update({
      where: { id: targetId },
      data: { username: `renamed_${suffix}` },
    });
    expect(
      (await db.adminAuditLog.findUniqueOrThrow({ where: { id: entry.id } }))
        .targetSnapshot,
    ).toMatchObject({ name: `audit_target_${suffix}` });
    const response = await audit.list({
      actorQuery: `AUDIT_ACTOR_${suffix}`,
      targetId: `AUDIT_TARGET_${suffix}`,
      limit: '50',
    });
    expect(response.items.map((item) => item.id)).toContain(entry.id);
  });
  it('finds legacy plugin actions and combines pagination with exclusive date filters', async () => {
    for (const date of ['2026-11-25T12:00:00Z', '2026-11-26T00:00:00Z']) {
      const entry = await db.adminAuditLog.create({
        data: {
          actorId,
          action: 'plugin.uninstalled',
          targetType: 'Plugin',
          targetId: `audit-${suffix}`,
          createdAt: new Date(date),
        },
      });
      logs.push(entry.id);
    }
    const result = await audit.list({
      module: 'plugins',
      action: 'PLUGIN_UNINSTALLED',
      targetId: suffix,
      from: '2026-11-25T00:00:00Z',
      to: '2026-11-26T00:00:00Z',
      limit: '100',
    });
    expect(result.total).toBe(1);
    expect(result.items[0].action).toBe('plugin.uninstalled');
    expect(
      await audit.export({ targetId: suffix, module: 'plugins' }),
    ).toContain('plugin.uninstalled');
  });
  it('keeps old-format rows readable without inventing an actor or result', async () => {
    const entry = await db.adminAuditLog.create({
      data: { action: 'LEGACY_EVENT', targetType: 'USER', targetId: suffix },
    });
    logs.push(entry.id);
    const result = await audit.list({
      targetId: suffix,
      action: 'LEGACY_EVENT',
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      actor: null,
      actorSnapshot: null,
      targetSnapshot: null,
    });
  });
  it('defaults to no expiry, audits policy changes and deletes only expired entries', async () => {
    const now = new Date();
    const old = await db.adminAuditLog.create({
      data: {
        actorId,
        action: 'USER_UPDATED',
        targetType: 'USER',
        targetId: String(targetId),
        createdAt: new Date(now.getTime() - 60 * 86400000),
      },
    });
    logs.push(old.id);
    const fresh = await db.adminAuditLog.create({
      data: {
        actorId,
        action: 'USER_UPDATED',
        targetType: 'USER',
        targetId: String(targetId),
        createdAt: now,
      },
    });
    logs.push(fresh.id);
    expect(await retention.read()).toEqual({
      retentionDays: null,
      updatedAt: null,
    });
    expect(await retention.expireBatch(now)).toBe(0);
    expect(
      await db.adminAuditLog.findUnique({ where: { id: old.id } }),
    ).not.toBeNull();
    const settings = await retention.save(
      { retentionDays: 30, expectedUpdatedAt: null },
      actorId,
    );
    ownsSettings = true;
    await expect(
      retention.save({ retentionDays: 90, expectedUpdatedAt: null }, actorId),
    ).rejects.toThrow('AUDIT_SETTINGS_CONFLICT');
    expect(await retention.expireBatch(now)).toBeGreaterThan(0);
    expect(
      await db.adminAuditLog.findUnique({ where: { id: old.id } }),
    ).toBeNull();
    expect(
      await db.adminAuditLog.findUnique({ where: { id: fresh.id } }),
    ).not.toBeNull();
    await retention.save(
      { retentionDays: null, expectedUpdatedAt: settings.updatedAt },
      actorId,
    );
    expect(
      await db.adminAuditLog.count({
        where: { actorId, action: 'AUDIT_RETENTION_UPDATED' },
      }),
    ).toBe(2);
  });
  it('retains immutable actor identity after account removal', async () => {
    const entry = await db.adminAuditLog.create({
      data: {
        actorId,
        action: 'USER_UPDATED',
        targetType: 'USER',
        targetId: String(targetId),
      },
    });
    logs.push(entry.id);
    await db.user.delete({ where: { id: actorId } });
    const result = await audit.list({ actorQuery: String(actorId) });
    const saved = result.items.find((item) => item.id === entry.id);
    expect(saved).toMatchObject({
      actorId: null,
      actor: null,
      actorSnapshot: { id: actorId, username: `audit_actor_${suffix}` },
    });
  });
});
