import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { admitSession } from '../session-admission';

const url = requireIntegrationDatabase();
describe('Session limits on isolated PostgreSQL', () => {
  let db: PrismaService, userId: number;
  const previous = process.env.DATABASE_URL;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    const name = 'session_limit_' + randomUUID();
    userId = (
      await db.user.create({
        data: {
          username: name,
          email: name + '@test.invalid',
          password: 'not-a-login-credential',
        },
      })
    ).id;
  });
  afterAll(async () => {
    try {
      if (userId) {
        await db.adminAuditLog.deleteMany({ where: { actorId: userId } });
        await db.configurationRevision.deleteMany({
          where: { actorId: userId },
        });
        await db.user.delete({ where: { id: userId } });
      }
      await db.systemConfiguration.deleteMany({
        where: { section: 'security' },
      });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('admits concurrent logins without exceeding the account cap', async () => {
    const expiresAt = new Date(Date.now() + 86400000);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        admitSession(db, { userId, expiresAt }, 2),
      ),
    );
    expect(results).toHaveLength(8);
    expect(
      await db.session.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
    ).toBe(2);
    expect(
      await db.session.count({ where: { userId, revokedAt: { not: null } } }),
    ).toBe(6);
    const revoked = results.flatMap((row) => row.revokedIds);
    expect(new Set(revoked).size).toBe(6);
  });
  it('permanently shortens existing expiries and does not revive them when policy grows', async () => {
    const repository = new ConfigurationRepository(db);
    const initial = await repository.read('security');
    const session = await db.session.create({
      data: {
        userId,
        createdAt: new Date(Date.now() - 7200000),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    const shorter = await repository.save(
      'security',
      { ...DEFAULT_CONFIGURATION.security, absoluteLifetimeHours: 1 },
      initial.version,
      { id: userId, username: 'test' },
    );
    const expired = await db.session.findUniqueOrThrow({
      where: { id: session.id },
    });
    expect(expired.expiresAt.getTime()).toBeLessThan(Date.now());
    await repository.save(
      'security',
      { ...DEFAULT_CONFIGURATION.security, absoluteLifetimeHours: 168 },
      shorter.version,
      { id: userId, username: 'test' },
    );
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: session.id } }))
        .expiresAt,
    ).toEqual(expired.expiresAt);
  });
  it('uses committed limits at admission instead of stale configuration cache values', async () => {
    const repository = new ConfigurationRepository(db);
    const current = await repository.read('security');
    await repository.save(
      'security',
      {
        ...DEFAULT_CONFIGURATION.security,
        maxConcurrentSessions: 1,
        absoluteLifetimeHours: 2,
      },
      current.version,
      { id: userId, username: 'test' },
    );
    const started = Date.now();
    const admitted = await admitSession(
      db,
      { userId, expiresAt: new Date(Date.now() + 7 * 86400000) },
      99,
      true,
    );
    expect(admitted.session.expiresAt.getTime()).toBeGreaterThanOrEqual(
      started + 7200000,
    );
    expect(admitted.session.expiresAt.getTime()).toBeLessThan(
      Date.now() + 7200001,
    );
    expect(
      await db.session.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
    ).toBe(1);
  });
});
