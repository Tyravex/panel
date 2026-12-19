import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { sign } from 'jsonwebtoken';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { MethodChallengesService } from '../method-challenges.service';
import { MethodSettingsService } from '../method-settings.service';
import { MethodLoginService } from '../method-login.service';
import { OAuthLoginService } from '../oauth-login.service';
const databaseUrl = requireIntegrationDatabase();
describe('account login methods on isolated PostgreSQL', () => {
  let db: PrismaService,
    challenges: MethodChallengesService,
    settings: MethodSettingsService,
    runtime: PluginRuntimeService,
    installer: FunctionalPluginInstallerService,
    lifecycle: PluginLifecycleService,
    login: MethodLoginService;
  let actor: number, other: number, session: string;
  const ids = ['tyravex.auth-discord', 'tyravex.auth-google'];
  const previous = {
    database: process.env.DATABASE_URL,
    key: process.env.PANEL_SECURITY_KEY,
    url: process.env.PANEL_PUBLIC_URL,
    jwt: process.env.JWT_SECRET,
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.PANEL_SECURITY_KEY = randomBytes(32).toString('base64');
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    process.env.PANEL_PUBLIC_URL = 'https://panel.example.test';
    db = new PrismaService();
    await db.$connect();
    if (
      (await db.plugin.count({ where: { id: { in: ids } } })) ||
      (await db.authenticationMethodSettings.count())
    )
      throw Error('REFUSE_EXISTING_TEST_STATE');
    for (const name of ['actor', 'other']) {
      const marker = randomUUID();
      const user = await db.user.create({
        data: {
          username: `methods_${name}_${marker.slice(0, 8)}`,
          email: `${marker}@methods.test.invalid`,
          password: await bcrypt.hash('test-password-only', 4),
        },
      });
      if (name === 'actor') actor = user.id;
      else other = user.id;
    }
    session = (
      await db.session.create({
        data: { userId: actor, expiresAt: new Date(Date.now() + 3600000) },
      })
    ).id;
    challenges = new MethodChallengesService(db);
    settings = new MethodSettingsService(db);
    runtime = new PluginRuntimeService(db);
    installer = new FunctionalPluginInstallerService(db);
    lifecycle = new PluginLifecycleService(db);
    login = new MethodLoginService(
      db,
      {} as never,
      {} as never,
      runtime,
      challenges,
    );
  });
  afterAll(async () => {
    try {
      for (const id of ids) {
        const row = await db.plugin.findUnique({ where: { id } });
        if (row) {
          if (row.status !== 'DISABLED') await lifecycle.disable(id, actor);
          await installer.uninstall(id, actor, id, true);
        }
      }
      await db.authenticationMethodSettings.deleteMany();
      await db.adminAuditLog.deleteMany({
        where: { actorId: { in: [actor, other] } },
      });
      await db.user.deleteMany({ where: { id: { in: [actor, other] } } });
    } finally {
      await db?.$disconnect();
      for (const [key, value] of Object.entries({
        DATABASE_URL: previous.database,
        PANEL_SECURITY_KEY: previous.key,
        PANEL_PUBLIC_URL: previous.url,
        JWT_SECRET: previous.jwt,
      })) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
  it('starts disabled and rejects stale administrative saves', async () => {
    expect((await settings.read()).enabled).toBe(false);
    await settings.save(actor, true, 0);
    expect((await settings.read()).enabled).toBe(true);
    await expect(settings.save(actor, false, 0)).rejects.toThrow(
      'LOGIN_METHOD_CONFLICT',
    );
  });
  it('consumes a browser-bound proof exactly once under contention', async () => {
    const token = await challenges.issue('AUTHENTICATE', 'browser', {
      challenge: 'value',
    });
    await expect(
      challenges.consume(token, 'AUTHENTICATE', 'other-browser'),
    ).rejects.toThrow();
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        challenges.consume(token, 'AUTHENTICATE', 'browser'),
      ),
    );
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
  });
  it('binds enrollment proofs to the account, session and purpose without burning a mismatched request', async () => {
    const token = await challenges.issue(
      'REGISTER',
      'browser',
      {},
      actor,
      session,
    );
    await expect(
      challenges.consume(token, 'REGISTER', 'browser', other, session),
    ).rejects.toThrow();
    await expect(
      challenges.consume(token, 'AUTHENTICATE', 'browser'),
    ).rejects.toThrow();
    expect(
      (await challenges.consume(token, 'REGISTER', 'browser', actor, session))
        .userId,
    ).toBe(actor);
  });
  it('rejects an expired challenge', async () => {
    const token = await challenges.issue('RESULT', 'browser', {}, actor);
    await db.loginMethodChallenge.updateMany({
      where: { userId: actor, purpose: 'RESULT' },
      data: { expiresAt: new Date(0) },
    });
    await expect(
      challenges.consume(token, 'RESULT', 'browser'),
    ).rejects.toThrow();
  });
  it('installs each optional provider disabled, encrypts configuration and enforces revision checks', async () => {
    for (const id of ids) {
      await installer.install(id, actor, id);
      const item = (await runtime.authenticationProviders()).find(
        (item) => item.id === id,
      )!;
      expect((await item.provider.configuration()).enabled).toBe(false);
      await item.provider.configure(
        {
          enabled: true,
          clientId: 'client-id',
          clientSecret: 'fixture-client-secret',
          revision: 0,
        },
        actor,
      );
      const status = await item.provider.configuration();
      expect(status).toMatchObject({
        enabled: true,
        hasSecret: true,
        revision: 1,
      });
      expect(JSON.stringify(status)).not.toContain('fixture-client-secret');
      await expect(
        item.provider.configure(
          { enabled: false, clientId: 'client-id', revision: 0 },
          actor,
        ),
      ).rejects.toThrow('LOGIN_METHOD_CONFLICT');
    }
  });
  it('never links or creates an account based on provider email', async () => {
    const item = (await runtime.authenticationProviders()).find(
      (item) => item.id === ids[0],
    )!;
    const verify = jest.spyOn(item.provider, 'verify').mockResolvedValue({
      subject: 'unlinked-subject',
      label: 'same-email@example.test',
    });
    try {
      const oauth = new OAuthLoginService(db, runtime, challenges, login);
      const start = await oauth.begin(ids[0], 'browser');
      const state = new URL(start.url).searchParams.get('state')!;
      await expect(
        oauth.callback(ids[0], state, 'code', 'browser', {} as Request),
      ).rejects.toThrow('LOGIN_IDENTITY_NOT_LINKED');
      expect(await db.userExternalIdentity.count()).toBe(0);
    } finally {
      verify.mockRestore();
    }
  });
  it('links only the confirmed session and prevents cross-account provider identity reuse', async () => {
    const item = (await runtime.authenticationProviders()).find(
      (item) => item.id === ids[0],
    )!;
    const verify = jest.spyOn(item.provider, 'verify').mockResolvedValue({
      subject: 'stable-subject',
      label: 'account@example.test',
    });
    try {
      const oauth = new OAuthLoginService(db, runtime, challenges, login);
      const start = await oauth.begin(ids[0], 'browser', actor, session);
      const state = new URL(start.url).searchParams.get('state')!;
      const request = {
        cookies: {
          access_token: sign(
            { sub: actor, sid: session, tokenType: 'access' },
            process.env.JWT_SECRET!,
          ),
        },
        headers: {},
      } as unknown as Request;
      expect(
        await oauth.callback(ids[0], state, 'code', 'browser', request),
      ).toBe('https://panel.example.test/profile#login-methods');
      await expect(
        db.userExternalIdentity.create({
          data: {
            userId: other,
            providerId: ids[0],
            subject: 'stable-subject',
            label: 'other',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    } finally {
      verify.mockRestore();
    }
  });
  it('rechecks provider state at session admission and preserves bindings across disable/re-enable', async () => {
    const identity = await db.userExternalIdentity.findFirstOrThrow({
      where: { userId: actor, providerId: ids[0] },
    });
    await db.$transaction((tx) =>
      login.authorize(tx, actor, {
        providerId: ids[0],
        identityId: identity.id,
        revision: 1,
      }),
    );
    await lifecycle.disable(ids[0], actor);
    await expect(
      db.$transaction((tx) =>
        login.authorize(tx, actor, {
          providerId: ids[0],
          identityId: identity.id,
          revision: 1,
        }),
      ),
    ).rejects.toThrow('LOGIN_METHOD_UNAVAILABLE');
    expect(
      await db.userExternalIdentity.count({ where: { id: identity.id } }),
    ).toBe(1);
    await lifecycle.enable(ids[0], actor);
    const provider = (await runtime.authenticationProviders()).find(
      (item) => item.id === ids[0],
    )!;
    expect((await provider.provider.configuration()).enabled).toBe(false);
  });
  it('does not admit a disabled account through a registered passkey', async () => {
    const key = await db.userPasskey.create({
      data: {
        userId: other,
        credentialId: randomUUID(),
        publicKey: Buffer.from('public-fixture'),
        transports: [],
        name: 'Test key',
      },
    });
    await db.user.update({ where: { id: other }, data: { isActive: false } });
    await expect(
      db.$transaction((tx) =>
        login.authorize(tx, other, { passkeyId: key.id }),
      ),
    ).rejects.toThrow('LOGIN_METHOD_UNAVAILABLE');
  });
});
