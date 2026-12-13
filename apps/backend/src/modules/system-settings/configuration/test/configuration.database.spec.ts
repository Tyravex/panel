import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { ConfigurationRepository } from '../configuration.repository';

const databaseUrl = requireIntegrationDatabase();
describe('Configuration transactions and immutable revisions', () => {
  let db: PrismaService, configuration: ConfigurationRepository;
  let actor: { id: number; username: string };
  const previous = process.env.DATABASE_URL;
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    db = new PrismaService();
    await db.$connect();
    if (await db.systemConfiguration.count())
      throw new Error('Refusing pre-existing configuration.');
    const id = randomUUID();
    actor = await db.user.create({
      data: {
        username: `config_${id}`,
        email: `${id}@test.invalid`,
        password: 'test-only',
      },
      select: { id: true, username: true },
    });
    configuration = new ConfigurationRepository(db);
  });
  afterAll(async () => {
    try {
      if (actor) {
        await db.systemConfiguration.deleteMany({
          where: {
            section: {
              in: ['maintenance', 'operations', 'resources', 'updates'],
            },
          },
        });
        await db.configurationRevision.deleteMany({
          where: { actorId: actor.id },
        });
        await db.adminAuditLog.deleteMany({ where: { actorId: actor.id } });
        await db.user.delete({ where: { id: actor.id } });
      }
      await db?.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('persists update policy with revisions and rejects unsupported automation', async () => {
    const saved = await configuration.save(
      'updates',
      {
        ...DEFAULT_CONFIGURATION.updates,
        channel: 'testing',
        checkIntervalHours: 12,
      },
      0,
      actor,
    );
    expect(saved).toMatchObject({
      version: 1,
      value: { channel: 'testing', automaticInstall: false },
    });
    expect((await configuration.history('updates'))[0]).toMatchObject({
      version: 1,
      actorName: actor.username,
    });
    await expect(
      configuration.save(
        'updates',
        { ...saved.value, automaticDownload: true, automaticInstall: true },
        1,
        actor,
      ),
    ).rejects.toThrow('PANEL_UPDATE_EXECUTOR_UNAVAILABLE');
    expect((await configuration.read('updates')).version).toBe(1);
  });
  it('persists the new history and resource sections through real database constraints', async () => {
    const history = await configuration.save(
      'operations',
      { historyRetentionDays: 30 },
      0,
      actor,
    );
    const presets = {
      presets: [
        {
          id: 'bot-small',
          name: 'Bot small',
          memoryMb: 512,
          cpuPercent: 10,
          diskMb: 1024,
        },
      ],
    };
    const resources = await configuration.save('resources', presets, 0, actor);
    expect(history).toMatchObject({
      section: 'operations',
      value: { historyRetentionDays: 30 },
      version: 1,
    });
    expect(resources).toMatchObject({
      section: 'resources',
      value: presets,
      version: 1,
    });
    configuration.clearCache();
    expect((await configuration.read('resources')).value).toEqual(presets);
    expect((await configuration.history('operations'))[0].value).toEqual({
      historyRetentionDays: 30,
    });
  });
  it('returns safe defaults, creates a real revision and rejects concurrent overwrites', async () => {
    expect((await configuration.read('maintenance')).value.mode).toBe('off');
    const banner = {
      ...DEFAULT_CONFIGURATION.maintenance,
      mode: 'banner' as const,
      messageEn: 'Planned maintenance',
    };
    expect(
      await configuration.save('maintenance', banner, 0, actor),
    ).toMatchObject({ version: 1, value: banner });
    const results = await Promise.allSettled([
      configuration.save(
        'maintenance',
        { ...banner, messageEn: 'Administrator A' },
        1,
        actor,
      ),
      configuration.save(
        'maintenance',
        { ...banner, messageEn: 'Administrator B' },
        1,
        actor,
      ),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const history = await configuration.history('maintenance');
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({
      version: 1,
      actorName: actor.username,
      value: banner,
    });
    await configuration.save('maintenance', history[1].value, 2, actor);
    expect((await configuration.history('maintenance'))[0].version).toBe(3);
    expect(await configuration.export(['maintenance'])).toMatchObject({
      format: 'tyravex.settings.v1',
      sections: { maintenance: banner },
    });
    expect(
      await db.adminAuditLog.count({
        where: {
          actorId: actor.id,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetId: 'maintenance',
        },
      }),
    ).toBe(3);
  });
});
