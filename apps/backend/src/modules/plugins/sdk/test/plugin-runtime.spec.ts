import { Logger } from '@nestjs/common';
import type { FunctionalPluginManifest } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type {
  BackendPluginEntry,
  BackendPluginHooks,
  PluginUsersPageInput,
} from '../backend-plugin';
import { PluginRuntimeService } from '../plugin-runtime.service';

const manifest: FunctionalPluginManifest = {
  schemaVersion: 1,
  compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' },
  id: 'example.optional',
  version: '1.0.0',
  type: 'integration',
  runtime: 'native',
  translations: {
    namespace: 'plugin.example.optional',
    defaultLanguage: 'en',
    languages: ['en'],
  },
  database: { schema: 'plugin_example_optional', migrations: ['001_initial'] },
  permissions: ['example:read'],
};
const entry = (hooks: BackendPluginHooks): BackendPluginEntry => ({
  definition: {
    manifest,
    initialMigration: ['fixture', 'fixture', 'fixture'],
    removeData: () => Promise.resolve(),
  },
  hooks: () => hooks,
});
const user = {
  id: 7,
  username: 'original',
  email: 'account@example.invalid',
  roles: [{ name: 'User' }],
};
const input = (
  query: Record<string, unknown> = {},
): PluginUsersPageInput<typeof user> => ({
  query,
  page: 1,
  limit: 20,
  search: '',
  permissions: [],
  loadUsers: () => Promise.resolve([structuredClone(user)]),
});
const runtime = (...plugins: BackendPluginEntry[]) =>
  new PluginRuntimeService({} as PrismaService, plugins);

describe('optional plugin runtime boundaries', () => {
  beforeEach(() =>
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
  );
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('keeps an empty host functional and denies unknown plugin-only requests', async () => {
    const host = runtime();
    await expect(host.loginSuccess(7, new Date())).resolves.toBeUndefined();
    expect(await host.usersPage(input())).toBeNull();
    expect(await host.userDetail(7, [])).toEqual({});
    await expect(
      host.usersPage(input({ privateFilter: 'requested' })),
    ).rejects.toThrow('UNSUPPORTED_USER_QUERY');
    expect(() =>
      host.workspaceProjection({ providerId: 'missing', data: {} }),
    ).toThrow('PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE');
    expect(() =>
      host.restoreWorkspace({
        extension: JSON.stringify({
          providerId: 'missing',
          data: {},
          ownerId: 7,
        }),
      }),
    ).toThrow('PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE');
  });

  it('isolates provider initialization failures without touching user data', async () => {
    const broken = entry({});
    broken.hooks = () => {
      throw new Error('plugin initialization failed');
    };
    const host = runtime(broken);
    await expect(host.loginSuccess(7, new Date())).resolves.toBeUndefined();
    expect(await host.userDetail(7, [])).toEqual({});
  });

  it('does not let a failed optional login recorder turn authentication into failure', async () => {
    const host = runtime(
      entry({
        loginSuccess: () => Promise.reject(new Error('optional failure')),
      }),
    );
    await expect(host.loginSuccess(7, new Date())).resolves.toBeUndefined();
  });

  it('identifies failed hooks independently without logging exception contents', async () => {
    const host = runtime(
      entry({
        loginSuccess: () => Promise.reject(new Error('SECRET_WEBHOOK_URL')),
        users: {
          queryKeys: [],
          fields: [],
          metadataFields: [],
          page: () => Promise.reject(new Error('SECRET_SQL_PARAMETERS')),
          detail: () => Promise.reject(new Error('SECRET_SQL_PARAMETERS')),
        },
      }),
    );
    await host.loginSuccess(7, new Date());
    await host.loginSuccess(7, new Date());
    await host.userDetail(7, []);
    const warn = jest.spyOn(Logger.prototype, 'warn');
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith({
      event: 'optional_plugin_hook_unavailable',
      pluginId: 'example.optional',
      hook: 'login',
      code: 'PLUGIN_HOOK_FAILED',
    });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ hook: 'detail' }),
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('SECRET_');
  });

  it('reports a timeout and permits another diagnostic only after the cooldown', async () => {
    jest.useFakeTimers();
    const host = runtime(entry({ loginSuccess: () => new Promise(() => {}) }));
    const first = host.loginSuccess(7, new Date());
    await jest.advanceTimersByTimeAsync(2001);
    await first;
    const second = host.loginSuccess(7, new Date());
    await jest.advanceTimersByTimeAsync(2001);
    await second;
    const warn = jest.spyOn(Logger.prototype, 'warn');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        hook: 'login',
        code: 'OPTIONAL_PLUGIN_TIMEOUT',
      }),
    );
    await jest.advanceTimersByTimeAsync(60_000);
    const third = host.loginSuccess(7, new Date());
    await jest.advanceTimersByTimeAsync(2001);
    await third;
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('bounds actual unfinished login work even after its callers reach their deadlines', async () => {
    jest.useFakeTimers();
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const record = jest.fn(() => pending);
    const host = runtime(entry({ loginSuccess: record }));
    try {
      const attempts = Array.from({ length: 10 }, () =>
        host.loginSuccess(7, new Date()),
      );
      await Promise.resolve();
      expect(record).toHaveBeenCalledTimes(4);
      await jest.advanceTimersByTimeAsync(2001);
      await Promise.all(attempts);
      await host.loginSuccess(7, new Date());
      expect(record).toHaveBeenCalledTimes(4);
      finish();
      await Promise.resolve();
      await Promise.resolve();
      await host.loginSuccess(7, new Date());
      expect(record).toHaveBeenCalledTimes(5);
    } finally {
      finish();
    }
  });

  it('omits failed unrequested enrichment but refuses to silently change a requested filter', async () => {
    const host = runtime(
      entry({
        users: {
          queryKeys: ['optionalFilter'],
          fields: ['extra'],
          metadataFields: ['featureEnabled'],
          page: () => Promise.reject(new Error('optional query failed')),
          detail: () => Promise.reject(new Error('optional detail failed')),
        },
      }),
    );
    expect(await host.usersPage(input())).toBeNull();
    expect(await host.userDetail(7, [])).toEqual({});
    await expect(
      host.usersPage(input({ optionalFilter: 'active' })),
    ).rejects.toThrow('PLUGIN_USER_QUERY_UNAVAILABLE');
  });

  it('preserves core identity and pagination while admitting only declared plugin fields', async () => {
    const host = runtime(
      entry({
        users: {
          queryKeys: [],
          fields: ['extra', 'username', 'roles'],
          metadataFields: ['featureEnabled', 'total'],
          page: async (value) => {
            const items = await value.loadUsers({} as never, [7]);
            for (const item of items) {
              const roles = Reflect.get(item, 'roles') as Array<{
                name: string;
              }>;
              roles.push({ name: 'Owner' });
            }
            return {
              items: items.map((item) => ({
                ...item,
                username: 'overwritten',
                extra: 'allowed',
                undeclared: 'hidden',
              })),
              total: 1,
              metadata: { featureEnabled: true, total: 999 },
            };
          },
          detail: () =>
            Promise.resolve({
              extra: 'allowed',
              username: 'overwritten',
              roles: [{ name: 'Owner' }],
              undeclared: 'hidden',
            }),
        },
      }),
    );
    expect(await host.usersPage(input())).toEqual({
      items: [{ ...user, extra: 'allowed' }],
      total: 1,
      metadata: { featureEnabled: true },
    });
    expect(await host.userDetail(7, [])).toEqual({ extra: 'allowed' });
  });

  it('does not allow one provider to replace another provider’s declared field', async () => {
    const first = entry({
      users: {
        queryKeys: [],
        fields: ['extra'],
        metadataFields: [],
        page: () => Promise.resolve(null),
        detail: () => Promise.resolve({ extra: 'first' }),
      },
    });
    const second = entry({
      users: {
        queryKeys: [],
        fields: ['extra'],
        metadataFields: [],
        page: () => Promise.resolve(null),
        detail: () => Promise.resolve({ extra: 'second' }),
      },
    });
    second.definition = {
      ...second.definition,
      manifest: { ...manifest, id: 'example.another' },
    };
    expect(await runtime(first, second).userDetail(7, [])).toEqual({
      extra: 'first',
    });
  });

  it('fails delegated authorization closed when a provider throws or times out', async () => {
    const authorize = jest.fn(() =>
      Promise.reject(new Error('authorization failed')),
    );
    const host = runtime(
      entry({
        workspace: {
          lock: () => Promise.resolve(),
          authorize,
          finish: () => Promise.resolve(),
          projectionPermissions: () => [],
        },
      }),
    );
    const access = { providerId: manifest.id, data: {} };
    await expect(
      host.authorizeWorkspace(
        {} as never,
        7,
        'service',
        'read',
        {},
        access,
        false,
      ),
    ).rejects.toThrow('authorization failed');
    jest.useFakeTimers();
    authorize.mockImplementation(() => new Promise<never>(() => undefined));
    const result = host.authorizeWorkspace(
      {} as never,
      7,
      'service',
      'read',
      {},
      access,
      false,
    );
    const rejected = expect(result).rejects.toThrow(
      'PLUGIN_WORKSPACE_PROVIDER_TIMEOUT',
    );
    await jest.advanceTimersByTimeAsync(5001);
    await rejected;
  });
});
