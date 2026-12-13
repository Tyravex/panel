import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { compare } from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import {
  createMigrationDatabase,
  migrationSql,
  serviceCutoverMigration,
} from '@/test/database/migration-database';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { SetupService } from '../setup.service';
import { SetupChecksService } from '../setup-checks.service';
import { isFreshInstallation } from '../setup-state';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { MailCredentialsService } from '@/modules/system-settings/mail/mail-credentials.service';

describe('first-run setup on its own isolated PostgreSQL database', () => {
  let fixture: Awaited<ReturnType<typeof createMigrationDatabase>>;
  let db: PrismaService;
  const previous = process.env.DATABASE_URL;
  const input = {
    owner: {
      username: 'setup-owner',
      email: 'OWNER@example.test',
      password: 'test-setup-password-only',
    },
    panelName: 'Test panel',
    language: 'pl',
    timeZone: 'Europe/Warsaw',
    registrationEnabled: false,
    defaultRole: 'User',
  };
  const ready = {
    check: () => Promise.resolve({ ready: true, checks: [] }),
  } as unknown as SetupChecksService;
  beforeEach(async () => {
    fixture = await createMigrationDatabase();
    const folders = (
      await readdir(resolve('prisma/migrations'), { withFileTypes: true })
    )
      .filter(
        (file) => file.isDirectory() && file.name >= serviceCutoverMigration,
      )
      .map((file) => file.name)
      .sort();
    for (const folder of folders)
      await fixture.client.query(await migrationSql(folder));
    const name = (
      await fixture.client.query<{ name: string }>(
        'SELECT current_database() AS name',
      )
    ).rows[0].name;
    if (!/^tyravex_migration_[a-f0-9]{32}$/.test(name))
      throw new Error('Unsafe test database');
    const url = new URL(requireIntegrationDatabase());
    url.pathname = `/${name}`;
    process.env.DATABASE_URL = url.toString();
    db = new PrismaService();
    await db.$connect();
  }, 60000);
  afterEach(async () => {
    await db?.$disconnect();
    await fixture?.close();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  it('creates exactly one protected Owner under simultaneous completion requests', async () => {
    const service = new SetupService(db, ready);
    const results = await Promise.allSettled([
      service.complete(input),
      service.complete(input),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = results.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({
      message: 'SETUP_ALREADY_COMPLETED',
    });
    const owner = await db.user.findFirstOrThrow({
      include: { roles: { include: { role: true } } },
    });
    expect(owner.email).toBe('owner@example.test');
    expect(owner.roles.map((binding) => binding.role.name)).toEqual(['Owner']);
    expect(await compare(input.owner.password, owner.password)).toBe(true);
    expect(await db.user.count()).toBe(1);
    expect(
      await db.panelInstallation.findUnique({ where: { id: 1 } }),
    ).toMatchObject({ defaultLanguage: 'pl', timeZone: 'Europe/Warsaw' });
    expect(
      await db.rbacSettings.findUnique({
        where: { id: 1 },
        include: { defaultRole: true },
      }),
    ).toMatchObject({ defaultRole: { name: 'User' } });
    expect(
      await db.role.findUnique({
        where: { name: 'User' },
        include: { permissions: true },
      }),
    ).toMatchObject({ permissions: [] });
  }, 60000);
  it('keeps setup closed after the original Owner is deleted', async () => {
    const service = new SetupService(db, ready);
    await service.complete(input);
    await db.user.deleteMany();
    expect(await isFreshInstallation(db)).toBe(false);
    await expect(service.complete(input)).rejects.toThrow(
      'SETUP_ALREADY_COMPLETED',
    );
    expect(await db.user.count()).toBe(0);
  }, 60000);
  it('refuses a legacy database containing an ordinary account', async () => {
    await db.user.create({
      data: {
        username: 'existing',
        email: 'existing@example.test',
        password: 'test-hash',
      },
    });
    await expect(new SetupService(db, ready).complete(input)).rejects.toThrow(
      'SETUP_ALREADY_COMPLETED',
    );
    expect(await db.panelInstallation.count()).toBe(0);
    expect(await db.role.count()).toBe(0);
  });
  it('rolls back Owner, roles and completion marker when any settings write fails', async () => {
    await db.panelBrandingSettings.create({
      data: { id: 1, panelName: 'Existing branding' },
    });
    await expect(new SetupService(db, ready).complete(input)).rejects.toThrow();
    expect(await db.user.count()).toBe(0);
    expect(await db.role.count()).toBe(0);
    expect(await db.panelInstallation.count()).toBe(0);
    expect(await db.panelSetting.count()).toBe(0);
  }, 60000);
  it('does not initialize anything when environment checks fail', async () => {
    const checks = {
      check: () => Promise.resolve({ ready: false, checks: [] }),
    } as unknown as SetupChecksService;
    await expect(new SetupService(db, checks).complete(input)).rejects.toThrow(
      'SETUP_CHECKS_FAILED',
    );
    expect(await db.user.count()).toBe(0);
    expect(await db.role.count()).toBe(0);
  });
  it('persists optional choices and host-bound SMTP ciphertext without enabling mail or account MFA', async () => {
    const oldKey = process.env.PANEL_SECURITY_KEY;
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 4).toString('base64');
    try {
      await new SetupService(db, ready).complete({
        ...input,
        preferences: {
          plugins: [],
          eggs: [],
          smtp: true,
          mfa: true,
          officialAddons: true,
        },
      });
      const owner = await db.user.findFirstOrThrow();
      const installation = await db.panelInstallation.findUniqueOrThrow({
        where: { id: 1 },
      });
      expect(installation.onboarding).toMatchObject({
        preferences: { smtp: true, mfa: true, officialAddons: true },
        items: [],
        completed: false,
      });
      expect(await db.eggRepository.count()).toBe(1);
      expect(await db.userMfa.count()).toBe(0);
      const config = {
        ...DEFAULT_CONFIGURATION.mail,
        host: 'smtp.example.test',
        username: 'owner@example.test',
      };
      await db.systemConfiguration.create({
        data: { section: 'mail', value: config },
      });
      const vault = new MailCredentialsService(db);
      const actor = { id: owner.id, username: owner.username };
      const password = 'isolated-test-smtp-password';
      await vault.save(config.host, config.username, password, actor);
      const stored = await db.panelMailCredential.findUniqueOrThrow({
        where: { id: 1 },
      });
      expect(stored.encryptedPassword).not.toContain(password);
      expect(
        await new MailCredentialsService(db).password(
          config.host,
          config.username,
        ),
      ).toBe(password);
      expect(
        await vault.password('different.example.test', config.username),
      ).toBeUndefined();
      expect(JSON.stringify(await db.adminAuditLog.findMany())).not.toContain(
        password,
      );
      expect(
        (
          await db.systemConfiguration.findUniqueOrThrow({
            where: { section: 'mail' },
          })
        ).value,
      ).toMatchObject({ enabled: false });
      await expect(
        vault.save('different.example.test', config.username, password, actor),
      ).rejects.toThrow('SMTP_CONFIGURATION_CHANGED');
      expect(await db.panelMailCredential.count()).toBe(1);
      await vault.remove(actor);
      expect(await db.panelMailCredential.count()).toBe(0);
    } finally {
      if (oldKey === undefined) delete process.env.PANEL_SECURITY_KEY;
      else process.env.PANEL_SECURITY_KEY = oldKey;
    }
  }, 60000);
});
