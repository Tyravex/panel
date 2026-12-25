import { asyncFixture } from '@/common/test/async-fixture';
import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { ServiceAccessService } from '@/modules/services/access/service-access.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { EmailChangeService } from '@/modules/auth/security/email-change/email-change.service';
import { AccountCredentialStore } from '../account-credential.store';
import { AccountCredentialsService } from '../account-credentials.service';
import { ClientApiService } from '../../client-api/client-api.service';
import { ServiceSftpService } from '@/modules/services/sftp/service-sftp.service';
import { fixturePublicKey } from './helpers/credential-fixtures';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { tokenHash } from '@/modules/auth/security/totp';

const url = requireIntegrationDatabase();
describe('account credentials, email confirmation and SFTP on isolated PostgreSQL', () => {
  let db: PrismaService,
    store: AccountCredentialStore,
    credentials: AccountCredentialsService,
    email: EmailChangeService,
    sftp: ServiceSftpService;
  let owner: number,
    other: number,
    member: number,
    category: string,
    service: string,
    node: string;
  const marker = randomUUID(),
    password = 'Account-fixture-password-123';
  const previous = {
    database: process.env.DATABASE_URL,
    key: process.env.PANEL_SECURITY_KEY,
    url: process.env.PANEL_PUBLIC_URL,
    sftp: process.env.SERVICE_SFTP_ENDPOINTS,
  };
  const sendText = jest
    .fn<Promise<void>, [string, string, string]>()
    .mockResolvedValue(undefined);
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.PANEL_SECURITY_KEY = randomBytes(32).toString('base64');
    process.env.PANEL_PUBLIC_URL = 'http://localhost:5173';
    db = new PrismaService();
    await db.$connect();
    const user = async (label: string) =>
      (
        await db.user.create({
          data: {
            username: `account_${label}_${marker}`,
            email: `${label}_${marker}@test.invalid`,
            password: await bcrypt.hash(password, 4),
          },
        })
      ).id;
    owner = await user('owner');
    other = await user('other');
    member = await user('member');
    category = (
      await db.serviceCategory.create({
        data: { key: 'account_' + marker, name: 'Account fixture' },
      })
    ).id;
    node = (
      await db.node.create({
        data: { name: 'account_' + marker, tokenHash: marker },
      })
    ).id;
    service = (
      await db.service.create({
        data: {
          name: 'Account fixture',
          categoryId: category,
          userId: owner,
          nodeId: node,
          installStatus: 'INSTALLED',
          diskMb: 64,
        },
      })
    ).id;
    const access = new ServiceAccessService(db),
      limits = {
        consumeBucket: jest.fn().mockResolvedValue({ allowed: true }),
      };
    const sensitive = new SensitiveActionsService(db, limits as never),
      mfa = new MfaService(
        db,
        new ConfigurationRepository(db),
        sensitive,
        limits as never,
      );
    store = new AccountCredentialStore(db);
    credentials = new AccountCredentialsService(
      db,
      store,
      sensitive,
      mfa,
      access,
    );
    email = new EmailChangeService(
      db,
      store,
      sensitive,
      mfa,
      {
        readiness: asyncFixture(() => ({ ready: true, publicUrlReady: true })),
        sendText,
      } as never,
      new SystemTaskRepository(db),
    );
    process.env.SERVICE_SFTP_ENDPOINTS = JSON.stringify({
      [node]: {
        enabled: true,
        host: '127.0.0.1',
        port: 2022,
        hostKeyFingerprint: 'SHA256:' + 'a'.repeat(43),
      },
    });
    sftp = new ServiceSftpService(
      db,
      access,
      { authenticateNode: asyncFixture(() => ({ id: node })) } as never,
      { getNodeCapabilities: () => ['service.sftp.v1'] } as never,
      store,
    );
  });
  afterAll(async () => {
    if (db) {
      await db.systemTask.deleteMany({
        where: { actorId: { in: [owner, other, member] } },
      });
      await db.adminAuditLog.deleteMany({
        where: { actorId: { in: [owner, other, member] } },
      });
      await db.service.deleteMany({ where: { id: service } });
      await db.node.deleteMany({ where: { id: node } });
      await db.serviceCategory.deleteMany({ where: { id: category } });
      await db.user.deleteMany({
        where: { id: { in: [owner, other, member] } },
      });
      await db.$disconnect();
    }
    for (const [key, value] of Object.entries({
      DATABASE_URL: previous.database,
      PANEL_SECURITY_KEY: previous.key,
      PANEL_PUBLIC_URL: previous.url,
      SERVICE_SFTP_ENDPOINTS: previous.sftp,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const input = (extra: Record<string, unknown> = {}) => ({
    label: 'Fixture',
    confirmationPassword: password,
    scopes: ['services:read'],
    serviceIds: [service],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    ...extra,
  });
  it('requires the current password and an unused second-factor proof for credentials and email changes', async () => {
    const publicKey = fixturePublicKey(),
      recovery = 'ABCDEF123456ABCDEF123456';
    await expect(
      credentials.createSsh(other, {
        label: 'Denied',
        publicKey,
        confirmationPassword: 'incorrect',
      }),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_INCORRECT');
    await expect(
      email.request(other, {
        email: `denied_${marker}@test.invalid`,
        confirmationPassword: 'incorrect',
      }),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_INCORRECT');
    await db.userMfa.create({
      data: {
        userId: other,
        enabledAt: new Date(),
        encryptedSecret: encryptSecuritySecret(
          'JBSWY3DPEHPK3PXP',
          `mfa:${other}`,
        ),
        recoveryHashes: [tokenHash(recovery)],
      },
    });
    await expect(
      credentials.createSsh(other, {
        label: 'Denied',
        publicKey,
        confirmationPassword: password,
      }),
    ).rejects.toThrow('ACCOUNT_MFA_REQUIRED');
    await expect(
      email.request(other, {
        email: `denied_${marker}@test.invalid`,
        confirmationPassword: password,
      }),
    ).rejects.toThrow('ACCOUNT_MFA_REQUIRED');
    const created = await credentials.createSsh(other, {
      label: 'Allowed',
      publicKey,
      confirmationPassword: password,
      code: recovery,
    });
    await expect(
      credentials.revoke(
        other,
        created.id,
        { confirmationPassword: password, code: recovery },
        'ssh',
      ),
    ).rejects.toThrow('ACCOUNT_MFA_REQUIRED');
    expect(
      await db.accountSshKey.count({
        where: { userId: other, revokedAt: null },
      }),
    ).toBe(1);
    await db.userMfa.delete({ where: { userId: other } });
  });
  it('stores hashes, restricts ownership and rejects revoked or expired API keys', async () => {
    const created = await credentials.createApi(owner, input());
    const listed = await store.apiKeys(owner);
    expect(JSON.stringify(listed)).not.toContain(created.token);
    expect((await store.authenticate(created.token)).userId).toBe(owner);
    await expect(
      credentials.revoke(
        other,
        created.id,
        { confirmationPassword: password },
        'api',
      ),
    ).rejects.toThrow();
    expect((await store.authenticate(created.token)).userId).toBe(owner);
    await credentials.revoke(
      owner,
      created.id,
      { confirmationPassword: password },
      'api',
    );
    await expect(store.authenticate(created.token)).rejects.toThrow();
    const expired = await credentials.createApi(owner, input());
    await db.$executeRaw`UPDATE "AccountApiKey" SET "createdAt"=CURRENT_TIMESTAMP-INTERVAL '2 days',"expiresAt"=CURRENT_TIMESTAMP-INTERVAL '1 day' WHERE "id"=${expired.id}::uuid`;
    await expect(store.authenticate(expired.token)).rejects.toThrow();
  });
  it('rechecks service membership instead of inheriting the token creator access forever', async () => {
    await db.serviceMember.create({
      data: {
        serviceId: service,
        userId: member,
        permissions: ['service:view'],
      },
    });
    await expect(
      credentials.createApi(member, input({ scopes: ['power:start'] })),
    ).rejects.toThrow();
    const created = await credentials.createApi(member, input()),
      principal = await store.authenticate(created.token);
    const client = new ClientApiService(
      db,
      new ServiceAccessService(db),
      {} as never,
      {} as never,
    );
    expect((await client.list(principal)).items).toHaveLength(1);
    await db.serviceMember.delete({
      where: { serviceId_userId: { serviceId: service, userId: member } },
    });
    expect((await client.list(principal)).items).toHaveLength(0);
    await expect(client.detail(principal, service)).rejects.toThrow();
  });
  it('binds SSH keys to their account and to the existing expiring SFTP grant', async () => {
    const publicKey = fixturePublicKey(),
      created = await credentials.createSsh(owner, {
        label: 'Workstation',
        publicKey,
        confirmationPassword: password,
      });
    await expect(
      credentials.createSsh(owner, {
        label: 'Duplicate',
        publicKey,
        confirmationPassword: password,
      }),
    ).rejects.toThrow();
    expect(
      await db.$transaction((tx) => store.matchesSshKey(other, publicKey, tx)),
    ).toBe(false);
    const grant = await sftp.issue(owner, service, {
      label: 'SSH fixture',
      ttlMinutes: 30,
      writable: false,
      secrets: false,
    });
    const result = await sftp.validate(node, 'fixture', {
      id: grant.credential.id,
      publicKey,
      leaseId: randomUUID(),
    });
    expect(result.serviceId).toBe(service);
    expect(result.writable).toBe(false);
    await credentials.revoke(
      owner,
      created.id,
      { confirmationPassword: password },
      'ssh',
    );
    await expect(
      sftp.validate(node, 'fixture', {
        id: grant.credential.id,
        publicKey,
        leaseId: randomUUID(),
      }),
    ).rejects.toThrow();
  });
  async function mailProof(changeId: string) {
    const task = await db.systemTask.findFirstOrThrow({
      where: { actorId: owner, kind: 'EMAIL_VERIFY' },
      orderBy: { createdAt: 'desc' },
    });
    const payload = JSON.parse(
      decryptSecuritySecret(task.encryptedPayload!, `system-task:${task.id}`),
    ) as { changeId: string; token: string };
    expect(payload.changeId).toBe(changeId);
    return payload;
  }
  it('leaves the old address unchanged until a single-use proof is confirmed and revokes sessions and API keys', async () => {
    const before = await db.user.findUniqueOrThrow({ where: { id: owner } }),
      target = `changed_${marker}@test.invalid`;
    await db.session.create({
      data: { userId: owner, expiresAt: new Date(Date.now() + 3600000) },
    });
    const api = await credentials.createApi(owner, input());
    await email.request(owner, {
      email: target,
      confirmationPassword: password,
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: owner } })).email,
    ).toBe(before.email);
    const pending = (await email.status(owner)).pending!;
    const proof = await mailProof(pending.id);
    await email.deliver(proof);
    expect(sendText.mock.calls.map((call) => call[0])).toEqual([
      target,
      before.email,
    ]);
    await expect(
      email.complete({ id: pending.id, token: 'a'.repeat(43) }),
    ).rejects.toThrow();
    const results = await Promise.allSettled([
      email.complete({ id: pending.id, token: proof.token }),
      email.complete({ id: pending.id, token: proof.token }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: owner } })).email,
    ).toBe(target);
    expect(
      await db.session.count({ where: { userId: owner, revokedAt: null } }),
    ).toBe(0);
    await expect(store.authenticate(api.token)).rejects.toThrow();
  });
  it('rejects cancelled links and bindings invalidated by a later password change', async () => {
    await email.request(owner, {
      email: `cancel_${marker}@test.invalid`,
      confirmationPassword: password,
    });
    let pending = (await email.status(owner)).pending!,
      proof = await mailProof(pending.id);
    await email.cancel(owner, pending.id);
    await expect(
      email.complete({ id: pending.id, token: proof.token }),
    ).rejects.toThrow();
    await email.request(owner, {
      email: `stale_${marker}@test.invalid`,
      confirmationPassword: password,
    });
    pending = (await email.status(owner)).pending!;
    proof = await mailProof(pending.id);
    await db.user.update({
      where: { id: owner },
      data: { password: await bcrypt.hash('changed-fixture-password', 4) },
    });
    await expect(
      email.complete({ id: pending.id, token: proof.token }),
    ).rejects.toThrow();
  });
});
