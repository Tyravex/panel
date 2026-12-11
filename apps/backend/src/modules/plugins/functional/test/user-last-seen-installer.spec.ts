import { createHash } from 'node:crypto';
import { FunctionalPluginInstallerService } from '../functional-plugin-installer.service';
import { PluginLifecycleService } from '../../lifecycle/plugin-lifecycle.service';
import { userLastSeenInitialMigration } from '@/plugins/user-last-seen/migrations/001-initial';
import { userLastSeenManifest as manifest } from '@/plugins/user-last-seen/manifest';

describe('User Last Seen native registration', () => {
  const id = 'tyravex.user-last-seen';
  const tx = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    plugin: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    permission: { upsert: jest.fn() },
    role: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const db = {
    plugin: { findUnique: jest.fn() },
    $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
  };
  let installer: FunctionalPluginInstallerService;
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([]);
    tx.plugin.create.mockImplementation(({ data }) => Promise.resolve(data));
    tx.permission.upsert.mockResolvedValue({ id: 'last-seen-permission' });
    tx.role.findUnique.mockResolvedValue({ id: 'owner' });
    installer = new FunctionalPluginInstallerService(db as never);
  });
  it('registers only its reviewed schema, one permission and the existing Owner role', async () => {
    expect(await installer.install(id, 7, id)).toEqual({
      id,
      version: manifest.version,
      status: 'INSTALLED',
    });
    expect(
      tx.$executeRawUnsafe.mock.calls.map((call: unknown[]) => call[0]),
    ).toEqual([...userLastSeenInitialMigration]);
    expect(tx.plugin.create).toHaveBeenCalledWith({
      data: {
        id,
        type: 'INTEGRATION',
        version: manifest.version,
        status: 'INSTALLED',
        storagePath: `native/${id}`,
      },
    });
    expect(tx.permission.upsert).toHaveBeenCalledTimes(1);
    expect(tx.permission.upsert).toHaveBeenCalledWith({
      where: { name: 'user-last-seen:read' },
      create: { name: 'user-last-seen:read' },
      update: {},
    });
    expect(tx.role.update).toHaveBeenCalledWith({
      where: { id: 'owner' },
      data: { permissions: { connect: { id: 'last-seen-permission' } } },
    });
    expect(tx.role.create).not.toHaveBeenCalled();
    expect(JSON.stringify(tx.$executeRawUnsafe.mock.calls)).not.toContain(
      'support_center',
    );
  });
  it('validates retained checksum and does not recreate or delete retained login history', async () => {
    const checksum = createHash('sha256')
      .update(userLastSeenInitialMigration.join('\n'))
      .digest('hex');
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ checksum }]);
    await installer.install(id, 7, id);
    expect(
      tx.$executeRawUnsafe.mock.calls.map((call: unknown[]) => call[0]),
    ).toEqual([...userLastSeenInitialMigration.slice(0, 2)]);
  });
  it('rejects changed retained migrations before plugin and permission registration', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ checksum: 'tampered' }]);
    await expect(installer.install(id, 7, id)).rejects.toThrow(
      'PLUGIN_MIGRATION_CHANGED',
    );
    expect(tx.plugin.create).not.toHaveBeenCalled();
    expect(tx.permission.upsert).not.toHaveBeenCalled();
  });
  it('requires disable before uninstall and retains all data when deletion is not requested', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'INSTALLED', storagePath: `native/${id}` },
      ]);
    await expect(installer.uninstall(id, 7, id, false)).rejects.toThrow(
      'PLUGIN_DISABLE_FIRST',
    );
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'DISABLED', storagePath: `native/${id}` },
      ]);
    expect(await installer.uninstall(id, 7, id, false)).toEqual({
      id,
      removed: true,
      dataRetained: true,
    });
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.role.update).not.toHaveBeenCalled();
  });
  it.each(['tyravex.user-last-seen', 'tyravex.support-center'])(
    'refuses a downgrade of newer native code for %s before running SQL',
    async (pluginId) => {
      tx.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ status: 'DISABLED', version: '99.0.0' }]);
      await expect(installer.upgrade(pluginId, 7, pluginId)).rejects.toThrow(
        'PLUGIN_NATIVE_VERSION_UNSUPPORTED',
      );
      expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(tx.plugin.updateMany).not.toHaveBeenCalled();
    },
  );
  it('blocks enabling unsupported User Last Seen versions but allows them to be disabled', async () => {
    const plugin = {
      id,
      type: 'INTEGRATION',
      version: '9.0.0',
      status: 'DISABLED',
      storagePath: `native/${id}`,
    };
    tx.plugin.findUnique.mockResolvedValue(plugin);
    const lifecycle = new PluginLifecycleService(db as never);
    await expect(lifecycle.enable(id, 7)).rejects.toThrow(
      'PLUGIN_NATIVE_VERSION_UNSUPPORTED',
    );
    expect(tx.plugin.updateMany).not.toHaveBeenCalled();
    tx.plugin.findUnique.mockResolvedValue({ ...plugin, status: 'INSTALLED' });
    tx.plugin.updateMany.mockResolvedValue({ count: 1 });
    tx.plugin.findUniqueOrThrow.mockResolvedValue({
      ...plugin,
      status: 'DISABLED',
    });
    await expect(lifecycle.disable(id, 7)).resolves.toMatchObject({
      status: 'DISABLED',
      version: '9.0.0',
    });
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
  it('keeps a metadata-compatible earlier installation usable without upgrading its database registration', async () => {
    const plugin = {
      id,
      type: 'INTEGRATION',
      version: '0.1.0',
      status: 'DISABLED',
      storagePath: `native/${id}`,
    };
    tx.plugin.findUnique.mockResolvedValue(plugin);
    tx.plugin.updateMany.mockResolvedValue({ count: 1 });
    tx.plugin.findUniqueOrThrow.mockResolvedValue({
      ...plugin,
      status: 'INSTALLED',
    });
    await expect(
      new PluginLifecycleService(db as never).enable(id, 7),
    ).resolves.toMatchObject({
      status: 'INSTALLED',
      version: '0.1.0',
    });
    expect(tx.plugin.updateMany).toHaveBeenCalledWith({
      where: { id, status: 'DISABLED' },
      data: { status: 'INSTALLED' },
    });
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
  it('drops only its own known tables and refuses cascading schema deletion', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'DISABLED', storagePath: `native/${id}` },
      ]);
    await installer.uninstall(id, 7, id, true);
    expect(
      tx.$executeRawUnsafe.mock.calls.map((call: unknown[]) => call[0]),
    ).toEqual([
      'DROP TABLE IF EXISTS plugin_user_last_seen.logins, plugin_user_last_seen.migrations RESTRICT',
      'DROP SCHEMA plugin_user_last_seen RESTRICT',
    ]);
  });
  it('coordinates enable and disable with the feature lock without touching data or roles', async () => {
    const plugin = {
      id,
      type: 'INTEGRATION',
      version: manifest.version,
      status: 'INSTALLED',
      storagePath: `native/${id}`,
    };
    tx.plugin.findUnique.mockResolvedValue(plugin);
    tx.plugin.updateMany.mockResolvedValue({ count: 1 });
    tx.plugin.findUniqueOrThrow.mockResolvedValue({
      ...plugin,
      status: 'DISABLED',
    });
    await new PluginLifecycleService(db as never).disable(id, 7);
    const rawCalls = tx.$queryRaw.mock.calls as unknown[][];
    expect(rawCalls[1][1]).toBe(`${id}.lifecycle`);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.role.update).not.toHaveBeenCalled();
  });
});
