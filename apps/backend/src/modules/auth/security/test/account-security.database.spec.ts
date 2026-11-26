import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { SensitiveActionsService } from '../sensitive-actions.service';
import { MfaService } from '../mfa.service';
import { SessionSecurityService } from '../session-security.service';
import { AdminUsersService } from '@/modules/users/admin-users.service';
import { AccountRecoveryService } from '../account-recovery.service';
import { totpCode } from '../totp';

const databaseUrl = requireIntegrationDatabase();
describe('MFA, session ownership and email recovery on PostgreSQL', () => {
  let db: PrismaService,
    config: ConfigurationRepository,
    mfa: MfaService,
    sessions: SessionSecurityService,
    recovery: AccountRecoveryService;
  let user: { id: number; username: string; email: string }, sessionId: string;
  let codes: string[] = [];
  const password = 'integration-password-9384';
  const limits = {
    consumeBucket: jest.fn().mockResolvedValue({ allowed: true }),
  };
  const sendText = jest
    .fn<Promise<void>, [string, string, string]>()
    .mockResolvedValue(undefined);
  const old = {
    database: process.env.DATABASE_URL,
    key: process.env.PANEL_SECURITY_KEY,
    url: process.env.PANEL_PUBLIC_URL,
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.PANEL_SECURITY_KEY = randomBytes(32).toString('base64');
    process.env.PANEL_PUBLIC_URL = 'http://localhost:5173';
    db = new PrismaService();
    await db.$connect();
    if (
      await db.systemConfiguration.findUnique({
        where: { section: 'security' },
      })
    )
      throw new Error('Refusing pre-existing security policy.');
    const unique = randomUUID();
    user = await db.user.create({
      data: {
        username: `security_${unique.replaceAll('-', '').slice(0, 18)}`,
        email: `${unique}@test.invalid`,
        password: await bcrypt.hash(password, 12),
      },
      select: { id: true, username: true, email: true },
    });
    sessionId = (
      await db.session.create({
        data: { userId: user.id, expiresAt: new Date(Date.now() + 3600000) },
      })
    ).id;
    const sensitive = new SensitiveActionsService(db, limits as never);
    config = new ConfigurationRepository(db);
    mfa = new MfaService(db, config, sensitive, limits as never);
    sessions = new SessionSecurityService(db);
    recovery = new AccountRecoveryService(
      db,
      new SystemTaskRepository(db),
      {
        readiness: () => Promise.resolve({ ready: true, publicUrlReady: true }),
        sendText,
      } as never,
      sensitive,
      mfa,
    );
    await config.save(
      'security',
      { ...DEFAULT_CONFIGURATION.security, mfaEnabled: true },
      0,
      user,
    );
  });
  afterAll(async () => {
    try {
      if (user) {
        await db.systemTask.deleteMany({ where: { kind: 'ACCOUNT_RECOVERY' } });
        await db.systemConfiguration.deleteMany({
          where: { section: 'security' },
        });
        await db.configurationRevision.deleteMany({
          where: { actorId: user.id },
        });
        await db.adminAuditLog.deleteMany({ where: { actorId: user.id } });
        await db.user.delete({ where: { id: user.id } });
      }
      await db?.$disconnect();
    } finally {
      for (const [key, value] of Object.entries({
        DATABASE_URL: old.database,
        PANEL_SECURITY_KEY: old.key,
        PANEL_PUBLIC_URL: old.url,
      }))
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
  });
  it('confirms encrypted enrollment, protects the current session and revokes other sessions', async () => {
    const other = await db.session.create({
      data: { userId: user.id, expiresAt: new Date(Date.now() + 3600000) },
    });
    const setup = await mfa.setup(user.id, password, user.username);
    expect(
      (await db.userMfa.findUniqueOrThrow({ where: { userId: user.id } }))
        .pendingSecret,
    ).not.toContain(setup.secret);
    const confirmed = await mfa.confirm(
      user.id,
      sessionId,
      totpCode(setup.secret, BigInt(Math.floor(Date.now() / 30000))),
    );
    codes = confirmed.recoveryCodes;
    expect(codes).toHaveLength(10);
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: sessionId } }))
        .mfaVerifiedAt,
    ).not.toBeNull();
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: other.id } }))
        .revokedAt,
    ).not.toBeNull();
    expect((await sessions.list(user.id, sessionId)).items).toHaveLength(1);
    await expect(
      sessions.revoke(user.id, sessionId, sessionId),
    ).rejects.toThrow('USE_LOGOUT_FOR_CURRENT_SESSION');
  });
  it('persists failed challenge attempts and consumes a login challenge and recovery code only once', async () => {
    const challenge = await mfa.beginLogin(user.id);
    expect(challenge).not.toBeNull();
    await expect(
      mfa.completeLogin(challenge!.challengeToken, 'invalid-code'),
    ).rejects.toThrow();
    expect(
      (
        await db.authenticationChallenge.findFirstOrThrow({
          where: { userId: user.id, purpose: 'MFA_LOGIN' },
        })
      ).attempts,
    ).toBe(1);
    expect(await mfa.completeLogin(challenge!.challengeToken, codes[0])).toBe(
      user.id,
    );
    await expect(
      mfa.completeLogin(challenge!.challengeToken, codes[1]),
    ).rejects.toThrow();
    const second = await mfa.beginLogin(user.id);
    await expect(
      mfa.completeLogin(second!.challengeToken, codes[0]),
    ).rejects.toThrow();
    expect((await mfa.status(user.id)).recoveryCodesRemaining).toBe(9);
  });
  it('keeps the MFA grace start unchanged when unrelated settings change', async () => {
    const initial = await config.read('security');
    const enabled = await config.save(
      'security',
      { ...initial.value, requireAdminMfa: true },
      initial.version,
      user,
    );
    const changed = await config.save(
      'security',
      {
        ...enabled.value,
        loginIpLimit: 40,
        mfaRequiredSince: '2099-01-01T00:00:00Z',
      },
      enabled.version,
      user,
    );
    expect(
      (changed.value as typeof DEFAULT_CONFIGURATION.security).mfaRequiredSince,
    ).toBe(
      (enabled.value as typeof DEFAULT_CONFIGURATION.security).mfaRequiredSince,
    );
  });
  it('preserves email verification on unchanged identity and clears it when the administrator changes the address', async () => {
    await db.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
    const admin = new AdminUsersService(db);
    await admin.update(
      user.id,
      { username: user.username, email: user.email },
      user.id,
    );
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
        .emailVerifiedAt,
    ).not.toBeNull();
    const email = 'changed-' + user.email;
    await admin.update(user.id, { username: user.username, email }, user.id);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
        .emailVerifiedAt,
    ).toBeNull();
    user.email = email;
  });
  it('queues requests uniformly, encrypts their payload and requires MFA for password reset', async () => {
    await recovery.requestReset(user.email);
    await recovery.requestReset('missing-account@test.invalid');
    const queued = await db.systemTask.findMany({
      where: { kind: 'ACCOUNT_RECOVERY' },
    });
    expect(queued).toHaveLength(2);
    expect(
      queued.every(
        (task) =>
          task.encryptedPayload &&
          !task.encryptedPayload.includes('@test.invalid'),
      ),
    ).toBe(true);
    await recovery.deliver('ACCOUNT_RECOVERY', { email: user.email });
    const text = sendText.mock.calls[0][2],
      match = /http:\/\/localhost:5173\/reset-password\?[^\s]+/.exec(text);
    const link = new URL(match![0]);
    await expect(
      recovery.complete(
        user.id,
        link.searchParams.get('token'),
        'PASSWORD_RESET',
        'replacement-password-987',
        'invalid',
      ),
    ).rejects.toThrow();
    expect(
      await recovery.complete(
        user.id,
        link.searchParams.get('token'),
        'PASSWORD_RESET',
        'replacement-password-987',
        codes[1],
      ),
    ).toEqual({ success: true });
    const changed = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(
      await bcrypt.compare('replacement-password-987', changed.password),
    ).toBe(true);
    expect(
      await db.session.count({ where: { userId: user.id, revokedAt: null } }),
    ).toBe(0);
    await expect(
      recovery.complete(
        user.id,
        link.searchParams.get('token'),
        'PASSWORD_RESET',
        'another-password-987',
        codes[2],
      ),
    ).rejects.toThrow();
  });
});
