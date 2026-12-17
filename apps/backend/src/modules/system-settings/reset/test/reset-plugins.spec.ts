import { resetPluginInventory, removeResetPluginData } from '../reset-plugins';
import {
  NATIVE_PLUGIN_DEFINITIONS,
  lockNativePlugin,
} from '@/modules/plugins/functional/native-plugin-registry';

jest.mock('@/modules/plugins/functional/native-plugin-registry', () => ({
  NATIVE_PLUGIN_DEFINITIONS: [
    {
      manifest: {
        id: 'tyravex.reset-test',
        version: '1.0.0',
        database: { schema: 'plugin_reset_test' },
      },
      onDisable: jest.fn(),
      beforeUninstall: jest.fn(),
      removeData: jest.fn(),
    },
  ],
  lockNativePlugin: jest.fn(),
}));

describe('reviewed plugin reset inventory', () => {
  const native = {
    id: 'tyravex.reset-test',
    type: 'INTEGRATION',
    version: '1.0.0',
    status: 'INSTALLED',
    storagePath: 'native/tyravex.reset-test',
    uninstallOperationId: null,
    updatedAt: new Date('2026-12-17T00:00:00Z'),
  };
  const db = {
    plugin: { findMany: jest.fn(), updateMany: jest.fn() },
    $queryRaw: jest.fn(),
  };
  beforeEach(() => {
    jest.clearAllMocks();
    db.plugin.findMany.mockResolvedValue([native]);
  });
  function schema(count = 2n) {
    db.$queryRaw
      .mockResolvedValueOnce([{ name: 'plugin_reset_test' }])
      .mockResolvedValueOnce([{ name: 'records' }])
      .mockResolvedValueOnce([{ count }]);
  }
  it('previews installed native data and uses disable/uninstall hooks inside the caller transaction', async () => {
    schema();
    const inventory = await resetPluginInventory(db as never, false);
    expect(inventory.blockers).toEqual([]);
    expect(inventory.entries).toEqual([
      expect.objectContaining({
        id: native.id,
        retained: false,
        tables: [{ name: 'records', count: 2 }],
      }),
    ]);
    await removeResetPluginData(db as never, inventory);
    const definition = NATIVE_PLUGIN_DEFINITIONS[0];
    expect(lockNativePlugin).toHaveBeenCalledWith(db, native.id);
    expect(definition.onDisable).toHaveBeenCalledWith(db);
    expect(definition.beforeUninstall).toHaveBeenCalledWith(db);
    expect(definition.removeData).toHaveBeenCalledWith(db);
  });
  it('cleans retained data of an uninstalled known plugin without needing a registry record', async () => {
    db.plugin.findMany.mockResolvedValue([]);
    schema();
    const inventory = await resetPluginInventory(db as never, false);
    expect(inventory.blockers).toEqual([]);
    expect(inventory.entries[0].orphaned).toBe(true);
    await removeResetPluginData(db as never, inventory);
    expect(NATIVE_PLUGIN_DEFINITIONS[0].removeData).toHaveBeenCalledWith(db);
  });
  it('does not clean retained plugins or invalidate review because retained plugin rows changed', async () => {
    schema(2n);
    const first = await resetPluginInventory(db as never, true);
    schema(3n);
    const second = await resetPluginInventory(db as never, true);
    expect(first.fingerprint).toEqual(second.fingerprint);
    await removeResetPluginData(db as never, second);
    expect(NATIVE_PLUGIN_DEFINITIONS[0].removeData).not.toHaveBeenCalled();
  });
  it('blocks an unknown empty schema instead of assuming that no tables means no data', async () => {
    db.plugin.findMany.mockResolvedValue([]);
    db.$queryRaw.mockResolvedValueOnce([{ name: 'unreviewed_extension' }]);
    const inventory = await resetPluginInventory(db as never, false);
    expect(inventory.blockers).toContain('RESET_UNKNOWN_SCHEMA');
    expect(inventory.unknownSchemas).toEqual(['unreviewed_extension']);
  });
  it.each(['INSTALLING', 'UNINSTALLING', 'FAILED'])(
    'blocks plugin lifecycle state %s',
    async (status) => {
      db.plugin.findMany.mockResolvedValue([{ ...native, status }]);
      schema();
      expect(
        (await resetPluginInventory(db as never, false)).blockers,
      ).toContain('RESET_ACTIVE_OPERATIONS');
    },
  );
  it('blocks unsupported native versions and missing registered schemas', async () => {
    db.plugin.findMany.mockResolvedValue([{ ...native, version: '9.0.0' }]);
    db.$queryRaw.mockResolvedValueOnce([]);
    expect((await resetPluginInventory(db as never, false)).blockers).toEqual(
      expect.arrayContaining([
        'RESET_PLUGIN_UNSUPPORTED',
        'RESET_PLUGIN_SCHEMA_INVALID',
      ]),
    );
  });
  it('plans only installer-owned presentation packages and rejects a traversal path', async () => {
    const language = {
      ...native,
      id: 'test.language',
      type: 'LANGUAGE',
      storagePath: 'test.language-12345678-1234-1234-1234-123456789abc/package',
    };
    db.plugin.findMany.mockResolvedValue([language]);
    db.$queryRaw.mockResolvedValueOnce([]);
    expect((await resetPluginInventory(db as never, false)).packages).toEqual([
      { id: language.id, storagePath: language.storagePath },
    ]);
    db.plugin.findMany.mockResolvedValue([
      { ...language, storagePath: '../outside/package' },
    ]);
    db.$queryRaw.mockResolvedValueOnce([]);
    expect((await resetPluginInventory(db as never, false)).blockers).toContain(
      'RESET_PLUGIN_STORAGE_INVALID',
    );
  });
});
