import {
  readdir,
  mkdtemp,
  rm,
  readFile,
  cp,
  mkdir,
  writeFile,
  lstat,
  unlink,
} from 'node:fs/promises';
import { join, resolve, sep, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, randomUUID, createHash, randomInt } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';
import {
  createMigrationDatabase,
  migrationSql,
  serviceCutoverMigration,
} from '@/test/database/migration-database';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { SetupService } from '@/modules/setup/setup.service';
import type { SetupChecksService } from '@/modules/setup/setup-checks.service';
import { isFreshInstallation } from '@/modules/setup/setup-state';
import { prepareSetupToken } from '@/modules/setup/setup-token-file';
import { ConfigurationRepository } from '../../configuration/configuration.repository';
import { PanelBackupStore } from '../../backups/panel-backup.store';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { totpCode } from '@/modules/auth/security/totp';
import { PanelResetService, resetProgress } from '../panel-reset.service';
import { executeOfflineReset } from '../reset-executor';
import { prepareResetSetup } from '../reset-setup';
import { resetInventory } from '../reset-inventory';
import { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';

describe('panel reset with real isolated PostgreSQL, Redis and encrypted backups', () => {
  let fixture: Awaited<ReturnType<typeof createMigrationDatabase>>,
    db: PrismaService,
    root: string,
    limits: RegistrationRateLimitStore,
    resets: PanelResetService,
    backups: PanelBackupStore;
  let owner: number, other: number;
  const password = 'reset-test-password-only';
  const env = { ...process.env };
  beforeEach(async () => {
    fixture = await createMigrationDatabase();
    for (const folder of (await readdir(resolve('prisma/migrations')))
      .filter(
        (name) => /^\d{14}_/.test(name) && name >= serviceCutoverMigration,
      )
      .sort())
      await fixture.client.query(await migrationSql(folder));
    // Independent databases share only the disposable Redis; keep rate-limit identities distinct.
    await fixture.client.query(`SELECT setval('"User_id_seq"', $1, false)`, [
      randomInt(100000, 1000000000),
    ]);
    const name = (
      await fixture.client.query<{ name: string }>(
        'SELECT current_database() AS name',
      )
    ).rows[0].name;
    if (!/^tyravex_migration_[a-f0-9]{32}$/.test(name))
      throw new Error('Unsafe reset fixture');
    const url = new URL(requireIntegrationDatabase());
    url.pathname = `/${name}`;
    root = await mkdtemp(join(tmpdir(), 'tyravex-panel-reset-'));
    Object.assign(process.env, {
      DATABASE_URL: url.toString(),
      DATABASE_POOL_MAX: '1',
      PANEL_BACKUP_KEY: randomBytes(32).toString('base64'),
      PANEL_SECURITY_KEY: randomBytes(32).toString('base64'),
      TYRAVEX_SETUP_TOKEN_FILE: join(root, 'setup-token'),
      PANEL_BRANDING_DIRECTORY: join(root, 'branding'),
      ARTWORK_DIRECTORY: join(root, 'artwork'),
      TYRAVEX_PLUGIN_STORAGE_DIR: join(root, 'plugins'),
    });
    db = new PrismaService();
    await db.$connect();
    const checks = {
      check: () => Promise.resolve({ ready: true }),
    } as SetupChecksService;
    await new SetupService(db, checks).complete({
      owner: {
        username: 'reset-owner',
        email: 'reset-owner@example.test',
        password,
      },
      panelName: 'Reset test',
      language: 'en',
      timeZone: 'UTC',
      registrationEnabled: false,
      defaultRole: 'User',
    });
    owner = (
      await db.user.findUniqueOrThrow({ where: { username: 'reset-owner' } })
    ).id;
    other = (
      await db.user.create({
        data: {
          username: 'reset-other',
          email: 'reset-other@example.test',
          password: 'not-a-real-password',
        },
      })
    ).id;
    limits = new RegistrationRateLimitStore(
      new ConfigService({ REDIS_URL: process.env.REDIS_TEST_URL }),
    );
    const sensitive = new SensitiveActionsService(db, limits);
    const mfa = new MfaService(
      db,
      new ConfigurationRepository(db),
      sensitive,
      limits,
    );
    backups = new PanelBackupStore({ root: join(root, 'reset-safety') });
    resets = new PanelResetService(db, sensitive, mfa, backups);
  }, 60000);
  afterEach(async () => {
    limits?.onModuleDestroy();
    await db?.$disconnect();
    await fixture?.close();
    if (root) {
      if (
        !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
        !basename(root).startsWith('tyravex-panel-reset-')
      )
        throw new Error('Unsafe reset fixture cleanup');
      await rm(root, { recursive: true, force: true });
    }
    for (const key of [
      'DATABASE_URL',
      'DATABASE_POOL_MAX',
      'PANEL_BACKUP_KEY',
      'PANEL_SECURITY_KEY',
      'TYRAVEX_SETUP_TOKEN_FILE',
      'PANEL_BRANDING_DIRECTORY',
      'ARTWORK_DIRECTORY',
      'TYRAVEX_PLUGIN_STORAGE_DIR',
    ]) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
  });
  async function accept(
    mode: 'full' | 'selective',
    keep: ('accounts' | 'services' | 'history' | 'plugins')[] = [],
  ) {
    const plan = await resets.preview(owner, { mode, keep });
    expect(plan.blockers).toEqual([]);
    const receipt = await resets.execute(owner, plan.id, {
      confirmationPassword: password,
      confirmation: plan.confirmation,
    });
    return { plan, receipt };
  }
  async function seedAccountCredentials() {
    for (const userId of [owner, other]) {
      await fixture.client.query(
        `INSERT INTO "AccountApiKey" ("id","userId","label","prefix","secretHash","scopes","serviceIds","expiresAt") VALUES ($1,$2,'reset fixture','test_reset',$3,ARRAY['services:read'],ARRAY['reset-fixture-service'],now()+INTERVAL '1 day')`,
        [randomUUID(), userId, randomBytes(32).toString('hex')],
      );
      await fixture.client.query(
        `INSERT INTO "AccountSshKey" ("id","userId","label","publicKey","fingerprint") VALUES ($1,$2,'reset fixture','ssh-ed25519 reset-fixture-only',$3)`,
        [randomUUID(), userId, `reset-fixture-${userId}`],
      );
      await fixture.client.query(
        `INSERT INTO "AccountEmailChange" ("id","userId","oldEmail","newEmail","securityFingerprint","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,$5,$6,now()+INTERVAL '1 hour')`,
        [
          randomUUID(),
          userId,
          `old-${userId}@example.test`,
          `new-${userId}@example.test`,
          randomBytes(32).toString('hex'),
          randomBytes(32).toString('hex'),
        ],
      );
    }
  }
  async function seedDerivedNotificationPreferences() {
    const category = await db.serviceCategory.create({
      data: { key: 'reset-derived', name: 'Reset derived preference fixture' },
    });
    const service = await db.service.create({
      data: {
        name: 'Derived preference fixture',
        userId: owner,
        categoryId: category.id,
      },
    });
    await db.notificationPreference.createMany({
      data: [owner, other].flatMap((userId) => [
        { userId, scopeKey: 'account', value: { channels: { toast: false } } },
        {
          userId,
          scopeKey: `service:${service.id}`,
          serviceId: service.id,
          value: { channels: { toast: true } },
        },
      ]),
    });
  }
  async function seedResetPlugins() {
    const installer = new FunctionalPluginInstallerService(db);
    for (const id of [
      'tyravex.support-center',
      'tyravex.user-last-seen',
      'tyravex.discord-notifications',
    ])
      await installer.install(id, owner, id);
    await db.$executeRaw`INSERT INTO plugin_user_last_seen.logins(user_id,last_login_at) VALUES (${owner},now())`;
    const languageId = 'reset.language.fixture';
    const storagePath = `${languageId}-${randomUUID()}/package`;
    const directory = join(
      process.env.TYRAVEX_PLUGIN_STORAGE_DIR!,
      storagePath,
    );
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({ id: languageId, version: '1.0.0' }),
    );
    await db.plugin.create({
      data: {
        id: languageId,
        type: 'LANGUAGE',
        version: '1.0.0',
        status: 'INSTALLED',
        storagePath,
      },
    });
    await db.language.create({
      data: {
        code: 'de',
        name: 'Reset fixture',
        pluginId: languageId,
        isBuiltIn: false,
        isFallback: false,
        isEnabled: true,
      },
    });
    return { installer, directory };
  }
  async function nativeSchemas() {
    return db.$queryRaw<
      { name: string }[]
    >`SELECT nspname AS name FROM pg_namespace WHERE nspname IN ('plugin_support_center','plugin_user_last_seen','plugin_discord_notifications') ORDER BY nspname`;
  }
  async function credentialOwners() {
    const api = await db.$queryRaw<
      { userId: number }[]
    >`SELECT "userId" FROM "AccountApiKey" ORDER BY "userId"`;
    const ssh = await db.$queryRaw<
      { userId: number }[]
    >`SELECT "userId" FROM "AccountSshKey" ORDER BY "userId"`;
    const email = await db.$queryRaw<
      { userId: number }[]
    >`SELECT "userId" FROM "AccountEmailChange" ORDER BY "userId"`;
    return {
      api: api.map((row) => row.userId),
      ssh: ssh.map((row) => row.userId),
      email: email.map((row) => row.userId),
    };
  }
  it('rejects non-Owners, wrong passwords, stale plans and replay', async () => {
    await expect(
      resets.preview(other, { mode: 'full', keep: [] }),
    ).rejects.toThrow('RESET_OWNER_REQUIRED');
    const plan = await resets.preview(owner, { mode: 'full', keep: [] });
    await expect(
      resets.execute(owner, plan.id, {
        confirmationPassword: 'wrong',
        confirmation: plan.confirmation,
      }),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_INCORRECT');
    await db.user.create({
      data: {
        username: 'changed',
        email: 'changed@example.test',
        password: 'unused',
      },
    });
    await expect(
      resets.execute(owner, plan.id, {
        confirmationPassword: password,
        confirmation: plan.confirmation,
      }),
    ).rejects.toThrow('RESET_PLAN_CHANGED');
    const fresh = await resets.preview(owner, { mode: 'full', keep: [] });
    const outcomes = await Promise.allSettled(
      [1, 2].map(() =>
        resets.execute(owner, fresh.id, {
          confirmationPassword: password,
          confirmation: fresh.confirmation,
        }),
      ),
    );
    expect(
      outcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(await db.user.count()).toBe(3);
  }, 60000);
  it('requires a fresh MFA proof and consumes it without disabling enrollment', async () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    await db.userMfa.create({
      data: {
        userId: owner,
        encryptedSecret: encryptSecuritySecret(secret, `mfa:${owner}`),
        enabledAt: new Date(),
        recoveryHashes: [],
      },
    });
    const plan = await resets.preview(owner, { mode: 'full', keep: [] });
    expect(plan.mfaRequired).toBe(true);
    await expect(
      resets.execute(owner, plan.id, {
        confirmationPassword: password,
        confirmation: plan.confirmation,
        mfaCode: 'invalid',
      }),
    ).rejects.toThrow('MFA_CODE_INVALID');
    const code = totpCode(secret, BigInt(Math.floor(Date.now() / 30000)));
    await resets.execute(owner, plan.id, {
      confirmationPassword: password,
      confirmation: plan.confirmation,
      mfaCode: code,
    });
    const row = await db.userMfa.findUniqueOrThrow({
      where: { userId: owner },
    });
    expect(row.enabledAt).not.toBeNull();
    expect(row.lastCounter).not.toBeNull();
  }, 60000);
  it('resets selectively, preserving the Owner and checked data, with a verified real backup', async () => {
    await seedAccountCredentials();
    await seedDerivedNotificationPreferences();
    await db.session.create({
      data: { userId: owner, expiresAt: new Date(Date.now() + 3600000) },
    });
    await db.systemConfiguration.create({
      data: { section: 'maintenance', value: { mode: 'banner' } },
    });
    const { plan, receipt } = await accept('selective');
    expect(plan.tables.find((table) => table.name === 'User')?.ownerOnly).toBe(
      true,
    );
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    const progress = await resetProgress(db, plan.id, receipt.receipt);
    expect(progress.status).toBe('RESET_DONE');
    expect(await db.user.count()).toBe(1);
    expect(await db.service.count()).toBe(0);
    expect(
      await db.notificationPreference.findMany({
        select: { userId: true, scopeKey: true },
      }),
    ).toEqual([{ userId: owner, scopeKey: 'account' }]);
    expect(
      plan.tables.find((table) => table.name === 'NotificationPreference')
        ?.ownerOnly,
    ).toBe(true);
    expect(await credentialOwners()).toEqual({
      api: [owner],
      ssh: [owner],
      email: [],
    });
    expect(
      plan.tables.find((table) => table.name === 'AccountApiKey')?.ownerOnly,
    ).toBe(true);
    expect(
      plan.tables.find((table) => table.name === 'AccountSshKey')?.ownerOnly,
    ).toBe(true);
    expect(await db.user.findUnique({ where: { id: owner } })).not.toBeNull();
    expect(await db.session.count()).toBe(0);
    expect(await db.systemConfiguration.count()).toBe(0);
    expect(await isFreshInstallation(db)).toBe(false);
    expect(
      await new ConfigurationRepository(db).read('maintenance'),
    ).toMatchObject({ value: { mode: 'off' } });
    const task = await db.systemTask.findUniqueOrThrow({
      where: { id: plan.id },
    });
    const result = task.result as { backupId: string; backupSha256: string };
    await expect(
      backups.verify(result.backupId, result.backupSha256),
    ).resolves.toMatchObject({ verified: true });
    expect(JSON.stringify(task)).not.toContain(password);
    await expect(resetProgress(db, plan.id, 'A'.repeat(43))).rejects.toThrow();
  }, 120000);
  it('fully resets its own database, rotates setup once and permits a new first Owner', async () => {
    await seedAccountCredentials();
    const original = prepareSetupToken({
      file: process.env.TYRAVEX_SETUP_TOKEN_FILE,
    });
    const { plan, receipt } = await accept('full');
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect((await resetProgress(db, plan.id, receipt.receipt)).status).toBe(
      'RESET_DB_DONE',
    );
    expect(await db.user.count()).toBe(0);
    expect(await credentialOwners()).toEqual({ api: [], ssh: [], email: [] });
    expect(await db.role.count()).toBe(0);
    expect(await isFreshInstallation(db)).toBe(true);
    expect(await prepareResetSetup(db)).toBe(true);
    const next = (
      await readFile(process.env.TYRAVEX_SETUP_TOKEN_FILE!, 'utf8')
    ).trim();
    expect(next).not.toBe(original.token);
    expect(await prepareResetSetup(db)).toBe(true);
    expect((await readFile(original.file, 'utf8')).trim()).toBe(next);
    const checks = {
      check: () => Promise.resolve({ ready: true }),
    } as SetupChecksService;
    await new SetupService(db, checks).complete({
      owner: { username: 'new-owner', email: 'new@example.test', password },
      panelName: 'New panel',
      language: 'pl',
      timeZone: 'UTC',
      registrationEnabled: false,
      defaultRole: 'User',
    });
    expect(await isFreshInstallation(db)).toBe(false);
    expect(await prepareResetSetup(db)).toBe(false);
    expect(await db.user.count()).toBe(1);
  }, 120000);
  it('refuses reset when another database client is still open, without deleting data', async () => {
    const { plan } = await accept('full');
    await executeOfflineReset(db, plan.id, backups);
    expect(
      await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }),
    ).toMatchObject({
      status: 'RESET_FAILED',
      errorCode: 'RESET_OTHER_DATABASE_CLIENTS',
    });
    expect(await db.user.count()).toBe(2);
  }, 60000);
  it('keeps both accounts and their credentials when selected, while invalidating email confirmations', async () => {
    await seedAccountCredentials();
    await seedDerivedNotificationPreferences();
    const { plan, receipt } = await accept('selective', ['accounts']);
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect((await resetProgress(db, plan.id, receipt.receipt)).status).toBe(
      'RESET_DONE',
    );
    const users = [owner, other].sort((a, b) => a - b);
    expect(await credentialOwners()).toEqual({
      api: users,
      ssh: users,
      email: [],
    });
    expect(await db.user.count()).toBe(2);
    expect(await db.service.count()).toBe(0);
    expect(
      await db.notificationPreference.findMany({
        select: { userId: true, scopeKey: true },
        orderBy: { userId: 'asc' },
      }),
    ).toEqual(users.map((userId) => ({ userId, scopeKey: 'account' })));
  }, 120000);
  it('does not delete data when the emergency backup cannot be created', async () => {
    const { plan } = await accept('full');
    await fixture.client.end();
    const unavailable = {
      create: () => Promise.reject(new Error('test backup failure')),
    } as unknown as PanelBackupStore;
    await executeOfflineReset(db, plan.id, unavailable);
    expect(
      await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }),
    ).toMatchObject({
      status: 'RESET_FAILED',
      errorCode: 'RESET_FAILED_SAFELY',
    });
    expect(await db.user.count()).toBe(2);
    expect(await db.panelInstallation.count()).toBe(1);
  }, 60000);
  it('rolls back earlier deletions after a database failure and keeps the emergency archive', async () => {
    await seedAccountCredentials();
    await fixture.client.query(
      `CREATE FUNCTION public.reset_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated rollback test'; END $$; CREATE TRIGGER reset_test_failure BEFORE DELETE ON "ServiceCategory" FOR EACH STATEMENT EXECUTE FUNCTION public.reset_test_failure()`,
    );
    await db.systemConfiguration.create({
      data: { section: 'maintenance', value: { mode: 'banner' } },
    });
    const { plan } = await accept('full');
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    const result = await db.systemTask.findUniqueOrThrow({
      where: { id: plan.id },
    });
    expect(result).toMatchObject({
      status: 'RESET_FAILED',
      errorCode: 'RESET_FAILED_SAFELY',
    });
    expect(await db.user.count()).toBe(2);
    const users = [owner, other].sort((a, b) => a - b);
    expect(await credentialOwners()).toEqual({
      api: users,
      ssh: users,
      email: users,
    });
    expect(await db.systemConfiguration.count()).toBe(1);
    expect(await db.panelInstallation.count()).toBe(1);
    expect(
      (await readdir(backups.root)).some((name) => name.endsWith('.tvxbackup')),
    ).toBe(true);
  }, 120000);
  it('keeps logical and foreign-key dependencies, and blocks remote resources or unknown schemas', async () => {
    const category = await db.serviceCategory.findFirstOrThrow();
    const service = await db.service.create({
      data: { name: 'draft fixture', userId: other, categoryId: category.id },
    });
    const kept = await resetInventory(db, {
      mode: 'selective',
      keep: ['services'],
    });
    expect(kept.keepOtherAccounts).toBe(true);
    expect(kept.effectiveKeep).toEqual(
      expect.arrayContaining([
        'services',
        'accounts',
        'eggs',
        'infrastructure',
      ]),
    );
    await db.service.update({
      where: { id: service.id },
      data: { installStatus: 'INSTALLED' },
    });
    expect(
      (await resets.preview(owner, { mode: 'full', keep: [] })).blockers,
    ).toContain('RESET_REMOTE_RESOURCES');
    await fixture.client.query(
      'CREATE TABLE "ExternalCustomerTable" (id integer)',
    );
    expect(
      (await resets.preview(owner, { mode: 'full', keep: [] })).blockers,
    ).toContain('RESET_UNKNOWN_SCHEMA');
  }, 60000);
  it.each(['full', 'selective'] as const)(
    'automatically removes active native plugins and downloaded files in a %s reset after a verified backup',
    async (mode) => {
      const { directory } = await seedResetPlugins();
      const { plan, receipt } = await accept(
        mode,
        mode === 'selective' ? ['accounts'] : [],
      );
      expect(plan.plugins).toHaveLength(4);
      expect(plan.plugins?.every((plugin) => !plugin.retained)).toBe(true);
      expect(
        plan.plugins?.find((plugin) => plugin.id === 'tyravex.user-last-seen')
          ?.tables,
      ).toContainEqual({ name: 'logins', count: 1 });
      await fixture.client.end();
      await executeOfflineReset(db, plan.id, backups);
      expect((await resetProgress(db, plan.id, receipt.receipt)).status).toBe(
        mode === 'full' ? 'RESET_DB_DONE' : 'RESET_DONE',
      );
      expect(await db.plugin.count()).toBe(0);
      expect(await nativeSchemas()).toEqual([]);
      await expect(lstat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
      const task = await db.systemTask.findUniqueOrThrow({
        where: { id: plan.id },
      });
      const result = task.result as { backupId: string; backupSha256: string };
      await expect(
        backups.verify(result.backupId, result.backupSha256),
      ).resolves.toMatchObject({ verified: true });
      expect(await db.user.count()).toBe(mode === 'full' ? 0 : 2);
      if (mode === 'full') expect(await prepareResetSetup(db)).toBe(true);
    },
    120000,
  );
  it('retains plugin registrations, files and changing data when plugins are selected for retention', async () => {
    const { directory } = await seedResetPlugins();
    const plan = await resets.preview(owner, {
      mode: 'selective',
      keep: ['plugins'],
    });
    expect(plan.blockers).toEqual([]);
    expect(plan.plugins?.every((plugin) => plugin.retained)).toBe(true);
    await db.$executeRaw`UPDATE plugin_user_last_seen.logins SET last_login_at=now()`;
    await db.$executeRaw`INSERT INTO plugin_user_last_seen.logins(user_id,last_login_at) VALUES (${other},now())`;
    await resets.execute(owner, plan.id, {
      confirmationPassword: password,
      confirmation: plan.confirmation,
    });
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('RESET_DONE');
    expect(await db.plugin.count()).toBe(4);
    expect(await nativeSchemas()).toHaveLength(3);
    expect(
      (
        await db.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) AS count FROM plugin_user_last_seen.logins`
      )[0].count,
    ).toBe(2n);
    expect((await lstat(directory)).isDirectory()).toBe(true);
  }, 120000);
  it('removes known orphaned schemas left by a data-retaining uninstall', async () => {
    const installer = new FunctionalPluginInstallerService(db);
    const id = 'tyravex.user-last-seen';
    await installer.install(id, owner, id);
    await new PluginLifecycleService(db).disable(id, owner);
    await installer.uninstall(id, owner, id, false);
    const { plan } = await accept('selective', ['accounts']);
    expect(plan.plugins).toContainEqual(
      expect.objectContaining({ id, orphaned: true, retained: false }),
    );
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('RESET_DONE');
    expect(await nativeSchemas()).toEqual([]);
  }, 120000);
  it('does not disable or remove any plugin when the safety backup fails', async () => {
    const { directory } = await seedResetPlugins();
    const { plan } = await accept('full');
    await fixture.client.end();
    const failingBackup = {
      create: () => Promise.reject(new Error('isolated backup failure')),
    } as unknown as PanelBackupStore;
    await executeOfflineReset(db, plan.id, failingBackup);
    expect(await db.plugin.count({ where: { status: 'INSTALLED' } })).toBe(4);
    expect(await nativeSchemas()).toHaveLength(3);
    expect((await lstat(directory)).isDirectory()).toBe(true);
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('RESET_FAILED');
  }, 60000);
  it('rolls back native schema removal when a plugin has an unexpected owned object; files remain intact', async () => {
    const { directory } = await seedResetPlugins();
    await db.$executeRawUnsafe(
      'CREATE TABLE plugin_user_last_seen.operator_notes (id integer)',
    );
    const { plan } = await accept('full');
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('RESET_FAILED');
    expect(await nativeSchemas()).toHaveLength(3);
    expect(await db.plugin.count({ where: { status: 'INSTALLED' } })).toBe(4);
    expect(await db.user.count()).toBe(2);
    expect((await lstat(directory)).isDirectory()).toBe(true);
  }, 120000);
  it('resumes post-commit file cleanup after restart without repeating a selective database reset', async () => {
    const { directory } = await seedResetPlugins();
    const { plan } = await accept('selective', ['accounts']);
    const obstruction = join(
      process.env.TYRAVEX_PLUGIN_STORAGE_DIR!,
      '.resetting',
    );
    await writeFile(obstruction, 'isolated cleanup interruption');
    await fixture.client.end();
    await executeOfflineReset(db, plan.id, backups);
    expect(
      await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }),
    ).toMatchObject({
      status: 'RESET_DB_DONE',
      errorCode: 'RESET_PLUGIN_CLEANUP_PENDING',
    });
    expect(await db.plugin.count()).toBe(0);
    expect(await nativeSchemas()).toEqual([]);
    expect((await lstat(directory)).isDirectory()).toBe(true);
    await unlink(obstruction);
    expect(await prepareResetSetup(db)).toBe(false);
    expect(
      await db.systemTask.findUniqueOrThrow({ where: { id: plan.id } }),
    ).toMatchObject({ status: 'RESET_DONE', errorCode: null });
    expect(await db.user.count()).toBe(2);
    await expect(lstat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
  }, 120000);
  it('executes both modes through real HTTP, restarts workers and serves the new setup without reopening an old installation', async () => {
    // The fixture applied every migration as SQL; record their actual checksums for setup preflight.
    await fixture.client.query(
      'CREATE TABLE "_prisma_migrations" (id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL, finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz, started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 1)',
    );
    for (const name of (await readdir(resolve('prisma/migrations')))
      .filter((name) => /^\d{14}_/.test(name))
      .sort())
      await fixture.client.query(
        'INSERT INTO "_prisma_migrations" (id,checksum,finished_at,migration_name) VALUES ($1,$2,now(),$3)',
        [
          randomUUID(),
          createHash('sha256')
            .update(await migrationSql(name))
            .digest('hex'),
          name,
        ],
      );
    const portServer = createServer();
    await new Promise<void>((resolve) =>
      portServer.listen(0, '127.0.0.1', resolve),
    );
    const port = (portServer.address() as { port: number }).port;
    await new Promise<void>((resolve) => portServer.close(() => resolve()));
    await fixture.client.end();
    await db.$disconnect();
    const childEnv: NodeJS.ProcessEnv = {};
    const backendDirectory = process.cwd();
    await cp(resolve('prisma/migrations'), join(root, 'prisma/migrations'), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    for (const key of [
      'PATH',
      'SystemRoot',
      'WINDIR',
      'TEMP',
      'TMP',
      'APPDATA',
      'LOCALAPPDATA',
      'USERPROFILE',
      'ProgramFiles',
      'ProgramData',
      'COMSPEC',
      'PATHEXT',
      'DATABASE_URL',
      'REDIS_URL',
      'PANEL_BACKUP_KEY',
      'PANEL_SECURITY_KEY',
      'PANEL_POSTGRES_CONTAINER',
      'PANEL_BRANDING_DIRECTORY',
      'ARTWORK_DIRECTORY',
      'TYRAVEX_PLUGIN_STORAGE_DIR',
      'TYRAVEX_SETUP_TOKEN_FILE',
    ])
      if (process.env[key] !== undefined) childEnv[key] = process.env[key];
    Object.assign(childEnv, {
      NODE_ENV: 'test',
      DOTENV_CONFIG_PATH: join(root, 'no-dotenv'),
      DATABASE_POOL_MAX: '2',
      JOB_WORKER_ENABLED: 'false',
      HTTP_BIND_HOST: '127.0.0.1',
      PORT: String(port),
      CORS_ORIGIN: `http://127.0.0.1:${port}`,
      JWT_SECRET: randomBytes(48).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(48).toString('hex'),
      TYRAVEX_SETUP_ENABLED: 'false',
      PANEL_BACKUP_DIRECTORY: join(root, 'http-backups'),
      TYRAVEX_DATA_DIRECTORY: root,
      TS_NODE_PROJECT: join(backendDirectory, 'tsconfig.json'),
    });
    const child = spawn(
      process.execPath,
      [
        '-r',
        require.resolve('ts-node/register/transpile-only'),
        '-r',
        require.resolve('tsconfig-paths/register'),
        join(backendDirectory, 'src/main.ts'),
      ],
      {
        cwd: root,
        env: childEnv,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let output = '';
    child.stdout.on('data', (chunk) => {
      output = (output + String(chunk)).slice(-16000);
    });
    child.stderr.on('data', (chunk) => {
      output = (output + String(chunk)).slice(-16000);
    });
    const base = `http://127.0.0.1:${port}`;
    const wait = async (check: () => Promise<boolean>) => {
      const deadline = Date.now() + 60000;
      while (Date.now() < deadline) {
        try {
          if (await check()) return;
        } catch {
          /* Listener switches between normal operation and setup. */
        }
        if (child.exitCode !== null)
          throw new Error(
            `Test backend exited (${child.exitCode}): ${output
              .split('\n')
              .filter((line) =>
                /Error:|Cannot resolve|Nest can't resolve/.test(line),
              )
              .map((line) =>
                line.replace(/postgres(?:ql)?:\/\/\S+/g, '[database]'),
              )
              .join('\n')
              .slice(-1500)}`,
          );
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      throw new Error('Isolated reset HTTP transition timed out');
    };
    const post = (path: string, value: unknown, cookie = '', token = '') =>
      fetch(base + path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          ...(token ? { 'X-Tyravex-Setup-Token': token } : {}),
        },
        body: JSON.stringify(value),
        signal: AbortSignal.timeout(10000),
      });
    const login = async (username: string) => {
      const response = await post('/auth/login', {
        usernameOrEmail: username,
        password,
      });
      expect(response.status).toBe(201);
      return response.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; ');
    };
    try {
      await wait(
        async () => (await fetch(base + '/auth/registration-settings')).ok,
      );
      expect(
        (await post('/admin/system/reset/preview', { mode: 'full', keep: [] }))
          .status,
      ).toBe(401);
      let cookie = await login('reset-owner');
      const preview = await post(
        '/admin/system/reset/preview',
        { mode: 'full', keep: [] },
        cookie,
      );
      expect(preview.status).toBe(201);
      const plan = (await preview.json()) as {
        id: string;
        confirmation: string;
        blockers: string[];
      };
      expect(plan.blockers).toEqual([]);
      const accepted = await post(
        `/admin/system/reset/${plan.id}/execute`,
        { confirmationPassword: password, confirmation: plan.confirmation },
        cookie,
      );
      expect(accepted.status).toBe(202);
      await wait(
        async () =>
          (
            (await (await fetch(base + '/setup/status')).json()) as {
              required?: boolean;
            }
          ).required === true,
      );
      const code = (
        await readFile(process.env.TYRAVEX_SETUP_TOKEN_FILE!, 'utf8')
      ).trim();
      const completed = await post(
        '/setup/complete',
        {
          owner: {
            username: 'http-new-owner',
            email: 'http-new@example.test',
            password,
          },
          panelName: 'HTTP reset',
          language: 'en',
          timeZone: 'UTC',
          registrationEnabled: false,
          defaultRole: 'User',
        },
        '',
        code,
      );
      expect(completed.status).toBe(201);
      await wait(
        async () => (await fetch(base + '/auth/registration-settings')).ok,
      );
      cookie = await login('http-new-owner');
      const selection = {
        mode: 'selective',
        keep: [
          'accounts',
          'infrastructure',
          'services',
          'eggs',
          'plugins',
          'appearance',
          'history',
        ],
      };
      const next = (await (
        await post('/admin/system/reset/preview', selection, cookie)
      ).json()) as { id: string; confirmation: string; blockers: string[] };
      expect(next.blockers).toEqual([]);
      const action = await post(
        `/admin/system/reset/${next.id}/execute`,
        { confirmationPassword: password, confirmation: next.confirmation },
        cookie,
      );
      expect(action.status).toBe(202);
      const receipt = (await action.json()) as { receipt: string };
      await wait(async () => {
        const status = await fetch(base + `/setup/reset/${next.id}`, {
          headers: { 'X-Tyravex-Reset-Receipt': receipt.receipt },
        });
        return (
          status.ok &&
          ((await status.json()) as { status?: string }).status === 'RESET_DONE'
        );
      });
      expect(
        (await fetch(base + '/auth/me', { headers: { Cookie: cookie } }))
          .status,
      ).toBe(401);
      await login('http-new-owner');
      expect(
        (
          (await (await fetch(base + '/setup/status')).json()) as {
            required: boolean;
          }
        ).required,
      ).toBe(false);
    } finally {
      if (child.exitCode === null) child.kill();
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null) resolve();
        else child.once('exit', () => resolve());
      });
    }
  }, 180000);
});
