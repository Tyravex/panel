import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';

describe('onboarding activation preserves the selected package identity', () => {
  const expected = {
    version: '1.0.0',
    storagePath: 'selected-package/package',
  };
  const plugin = {
    id: 'example.language',
    type: 'LANGUAGE',
    status: 'DISABLED',
    ...expected,
  };
  const tx = {
    plugin: { findUnique: jest.fn(), updateMany: jest.fn() },
    language: { updateMany: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  let service: PluginLifecycleService;
  beforeEach(() => {
    jest.resetAllMocks();
    tx.plugin.findUnique.mockResolvedValue(plugin);
    service = new PluginLifecycleService({
      $transaction: (work: (db: typeof tx) => Promise<unknown>) => work(tx),
    } as never);
  });
  it('rejects a package version or storage path changed after selection before changing status', async () => {
    tx.plugin.findUnique.mockResolvedValue({
      ...plugin,
      version: '2.0.0',
      storagePath: 'replacement-package/package',
    });
    await expect(service.enable(plugin.id, 7, expected)).rejects.toThrow(
      'PLUGIN_CHANGED_AFTER_SELECTION',
    );
    expect(tx.plugin.updateMany).not.toHaveBeenCalled();
  });
  it('also includes the pin in the atomic status predicate to close a change between lookup and update', async () => {
    tx.plugin.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.enable(plugin.id, 7, expected)).rejects.toThrow(
      'Plugin was modified concurrently.',
    );
    expect(tx.plugin.updateMany).toHaveBeenCalledWith({
      where: { id: plugin.id, status: 'DISABLED', ...expected },
      data: { status: 'INSTALLED' },
    });
    expect(tx.language.updateMany).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
});
