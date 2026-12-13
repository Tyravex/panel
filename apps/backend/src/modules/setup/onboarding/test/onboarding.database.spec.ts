import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaService } from '@/prisma/prisma.service';
import {
  createMigrationDatabase,
  migrationSql,
  serviceCutoverMigration,
} from '@/test/database/migration-database';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { SetupOnboardingService } from '../setup-onboarding.service';
import { SetupOnboardingOwnerGuard } from '../setup-onboarding-owner.guard';
import { bundledPluginDigest } from '../onboarding-catalog.service';
import { nativePluginDefinition } from '@/modules/plugins/functional/native-plugin-registry';
import { defaultPreferences, ONBOARDING_LEASE_MS } from '../onboarding.input';

jest.mock('@/modules/plugins/functional/native-plugin-registry', () => {
  const definition = {
    manifest: {
      schemaVersion: 1,
      id: 'example.onboarding',
      version: '1.0.0',
      compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' },
      type: 'integration',
      runtime: 'native',
      translations: {
        namespace: 'plugin.example.onboarding',
        defaultLanguage: 'en',
        languages: ['en'],
      },
      permissions: [],
      database: {
        schema: 'plugin_example_onboarding',
        migrations: ['001_initial'],
      },
    },
    initialMigration: [],
    removeData: jest.fn(),
  };
  return {
    NATIVE_PLUGIN_DEFINITIONS: [definition],
    nativePluginDefinition: (id: string) =>
      id === definition.manifest.id ? definition : undefined,
  };
});

describe('onboarding receipt persistence and cross-client claims in an owned migration database', () => {
  let fixture: Awaited<ReturnType<typeof createMigrationDatabase>>;
  let first: PrismaService;
  let second: PrismaService;
  let ownerId: number;
  const previousUrl = process.env.DATABASE_URL;
  const installer = { install: jest.fn() };
  const input = {
    kind: 'plugin' as const,
    id: 'example.onboarding',
    version: '1.0.0',
    sha256: bundledPluginDigest(
      nativePluginDefinition('example.onboarding')!.manifest,
    ),
    requestId: '51e5d35d-7327-46b3-9020-afb40131dce6',
  };
  const service = (db: PrismaService) =>
    new SetupOnboardingService(
      db,
      {} as never,
      new SetupOnboardingOwnerGuard(db),
      installer as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  beforeAll(async () => {
    fixture = await createMigrationDatabase();
    const folders = (
      await readdir(resolve('prisma/migrations'), { withFileTypes: true })
    )
      .filter(
        (item) => item.isDirectory() && item.name >= serviceCutoverMigration,
      )
      .map((item) => item.name)
      .sort();
    for (const folder of folders)
      await fixture.client.query(await migrationSql(folder));
    const name = (
      await fixture.client.query<{ name: string }>(
        'SELECT current_database() AS name',
      )
    ).rows[0].name;
    if (!/^tyravex_migration_[a-f0-9]{32}$/.test(name))
      throw new Error('Unsafe onboarding test database');
    const url = new URL(requireIntegrationDatabase());
    url.pathname = `/${name}`;
    process.env.DATABASE_URL = url.toString();
    first = new PrismaService();
    second = new PrismaService();
    await Promise.all([first.$connect(), second.$connect()]);
    const owner = await first.role.create({ data: { name: 'Owner' } });
    ownerId = (
      await first.user.create({
        data: {
          username: 'onboarding-owner',
          email: 'onboarding-owner@example.invalid',
          password: 'test-fixture',
          roles: { create: { roleId: owner.id } },
        },
      })
    ).id;
    await first.panelInstallation.create({
      data: { id: 1, defaultLanguage: 'en', timeZone: 'UTC', onboarding: {} },
    });
  }, 60000);
  beforeEach(async () => {
    installer.install.mockReset().mockResolvedValue({});
    await first.panelInstallation.update({
      where: { id: 1 },
      data: {
        onboarding: {
          revision: 1,
          preferences: { ...defaultPreferences() },
          items: [],
          completed: false,
        },
      },
    });
    await first.adminAuditLog.deleteMany({ where: { actorId: ownerId } });
  });
  afterAll(async () => {
    try {
      await Promise.all([first?.$disconnect(), second?.$disconnect()]);
    } finally {
      await fixture?.close();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });

  it('serializes competing claims from two clients and retains the result for a new service instance', async () => {
    let finish!: () => void;
    let started!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    installer.install.mockImplementation(() => {
      started();
      return pending;
    });
    const running = service(first).item(ownerId, input);
    await Promise.race([
      entered,
      running.then(() => {
        throw new Error('Installer did not enter the expected pending state');
      }),
    ]);
    try {
      expect(await service(second).item(ownerId, input)).toMatchObject({
        status: 'RUNNING',
      });
      await expect(
        service(second).item(ownerId, {
          ...input,
          requestId: '86f4222b-e240-44a7-a359-e61c13f7c4c5',
        }),
      ).rejects.toThrow('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
      expect(installer.install).toHaveBeenCalledTimes(1);
      await service(second).preferences(ownerId, {
        plugins: [input.id],
        eggs: [],
        smtp: true,
        mfa: false,
      });
    } finally {
      finish();
    }
    const outcome = await running;
    expect(outcome.status).toBe('SUCCEEDED');
    expect(await service(second).item(ownerId, input)).toEqual(outcome);
    const status = await service(second).status();
    expect(status.preferences.smtp).toBe(true);
    expect(status.items).toHaveLength(1);
    expect(
      await first.adminAuditLog.count({
        where: {
          actorId: ownerId,
          metadata: { path: ['onboardingEvent'], equals: 'ITEM_STARTED' },
        },
      }),
    ).toBe(1);
  });
  it('persists an uncertain action and never replays it after a process replacement', async () => {
    installer.install.mockRejectedValue(
      new Error('simulated lost acknowledgement'),
    );
    expect(await service(first).item(ownerId, input)).toMatchObject({
      status: 'UNKNOWN',
    });
    expect(await service(second).item(ownerId, input)).toMatchObject({
      status: 'UNKNOWN',
    });
    await expect(
      service(second).item(ownerId, {
        ...input,
        requestId: '86f4222b-e240-44a7-a359-e61c13f7c4c5',
      }),
    ).rejects.toThrow('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
    expect(installer.install).toHaveBeenCalledTimes(1);
    expect(await first.panelInstallation.count()).toBe(1);
    expect(await first.user.count()).toBe(1);
  });
  it('shows a stale persisted lease as unknown without GET writes and preserves it when finishing the checklist', async () => {
    const started = Date.now() - ONBOARDING_LEASE_MS - 1000;
    await first.panelInstallation.update({
      where: { id: 1 },
      data: {
        onboarding: {
          revision: 1,
          preferences: { ...defaultPreferences() },
          completed: false,
          items: [
            {
              ...input,
              status: 'RUNNING',
              startedAt: new Date(started).toISOString(),
              leaseExpiresAt: new Date(
                started + ONBOARDING_LEASE_MS,
              ).toISOString(),
            },
          ],
        },
      },
    });
    expect((await service(second).status()).items[0].status).toBe('UNKNOWN');
    const persisted = await first.panelInstallation.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(persisted.onboarding).toMatchObject({
      items: [{ status: 'RUNNING' }],
    });
    expect(await service(second).complete(ownerId, {})).toMatchObject({
      completed: true,
      items: [{ status: 'UNKNOWN' }],
    });
    expect(installer.install).not.toHaveBeenCalled();
  });
});
