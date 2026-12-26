import { testMatch } from '@/common/test/matchers';
import { FunctionalPluginInstallerService } from '../functional-plugin-installer.service';
import { supportCenterManifest as manifest } from '@/plugins/support-center/manifest';
import { NATIVE_PLUGIN_DEFINITIONS } from '../native-plugin-registry';

describe('local functional plugin installation', () => {
  let tx: ReturnType<typeof createTxFixture>;
  function createTxFixture() {
    return {
      $queryRaw: jest.fn().mockResolvedValue([]),
      $executeRaw: jest.fn(),
      $executeRawUnsafe: jest.fn<unknown, [string, ...unknown[]]>(),
      plugin: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: manifest.id,
          version: manifest.version,
          status: 'INSTALLED',
        }),
        delete: jest.fn(),
      },
      permission: {
        upsert: jest
          .fn()
          .mockImplementation(({ create }: { create: { name: string } }) => ({
            id: create.name,
          })),
      },
      role: {
        upsert: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'new-support' }),
        findUnique: jest
          .fn()
          .mockImplementation(({ where }: { where: { name: string } }) =>
            where.name === 'Owner' ? { id: 'owner' } : null,
          ),
        update: jest.fn(),
      },
      adminAuditLog: { create: jest.fn() },
    };
  }
  let prisma: ReturnType<typeof createPrismaFixture>;
  function createPrismaFixture() {
    return {
      plugin: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest
        .fn()
        .mockImplementation((fn: (transaction: typeof tx) => unknown) =>
          fn(tx),
        ),
    };
  }
  let installer: FunctionalPluginInstallerService;
  beforeEach(() => {
    tx = createTxFixture();
    prisma = createPrismaFixture();
    installer = new FunctionalPluginInstallerService(
      prisma as unknown as ConstructorParameters<
        typeof FunctionalPluginInstallerService
      >[0],
    );
  });
  it('listing local plugins does not create schemas or register permissions', async () => {
    expect(await installer.localCatalog()).toMatchObject(
      NATIVE_PLUGIN_DEFINITIONS.map(({ manifest }) => ({
        manifest: { id: manifest.id },
        source: 'BUNDLED',
        installed: null,
      })),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
  it('rejects unknown plugins and missing confirmation before database writes', async () => {
    await expect(
      installer.install('evil.plugin', 1, 'evil.plugin'),
    ).rejects.toThrow('PLUGIN_NOT_FOUND');
    await expect(installer.install(manifest.id, 1, '')).rejects.toThrow(
      'PLUGIN_CONFIRMATION_REQUIRED',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('runs only reviewed static migrations inside the registration transaction', async () => {
    await installer.install(manifest.id, 1, manifest.id);
    expect(tx.$executeRawUnsafe.mock.calls[0][0]).toBe(
      'CREATE SCHEMA IF NOT EXISTS plugin_support_center',
    );
    expect(tx.plugin.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({
        type: 'INTEGRATION',
        storagePath: `native/${manifest.id}`,
      }),
    });
    expect(tx.permission.upsert).toHaveBeenCalledTimes(3);
    expect(tx.role.create).toHaveBeenCalledWith({
      data: {
        name: 'Support',
        permissions: {
          connect: [{ name: 'support:read' }, { name: 'support:manage' }],
        },
      },
    });
    expect(tx.role.findUnique).toHaveBeenCalledWith({
      where: { name: 'Owner' },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({
        actorId: 1,
        action: 'PLUGIN_LOCAL_INSTALLED',
      }),
    });
  });
  it('rejects installation over an existing plugin', async () => {
    tx.plugin.findUnique.mockResolvedValue({ id: manifest.id });
    await expect(
      installer.install(manifest.id, 1, manifest.id),
    ).rejects.toThrow('PLUGIN_ALREADY_INSTALLED');
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
  it('installs an explicitly confirmed batch item without activating its runtime', async () => {
    tx.plugin.create.mockResolvedValue({
      id: manifest.id,
      version: manifest.version,
      status: 'DISABLED',
    });
    const result = await installer.install(manifest.id, 7, manifest.id, {
      expectedVersion: manifest.version,
      startDisabled: true,
    });
    expect(result.status).toBe('DISABLED');
    expect(tx.plugin.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({ status: 'DISABLED' }),
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({ actorId: 7 }),
    });
  });
  it('rejects a stale confirmation of the compiled version before starting installation', async () => {
    await expect(
      installer.install(manifest.id, 7, manifest.id, {
        expectedVersion: '999.0.0',
        startDisabled: true,
      }),
    ).rejects.toThrow('PLUGIN_CATALOG_CHANGED');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('checks the installed version under lock before running upgrade migrations', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ status: 'DISABLED', version: '0.1.0' }]);
    await expect(
      installer.upgrade(manifest.id, 7, manifest.id, {
        expectedVersion: manifest.version,
        expectedInstalledVersion: '0.0.1',
      }),
    ).rejects.toThrow('PLUGIN_CATALOG_CHANGED');
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it('does not replay a retained migration whose checksum changed', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ checksum: 'changed' }]);
    await expect(
      installer.install(manifest.id, 1, manifest.id),
    ).rejects.toThrow('PLUGIN_MIGRATION_CHANGED');
    expect(tx.plugin.create).not.toHaveBeenCalled();
  });
  it('requires disable before uninstalling and preserves data by default choice', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'INSTALLED', storagePath: `native/${manifest.id}` },
      ]);
    await expect(
      installer.uninstall(manifest.id, 1, manifest.id, false),
    ).rejects.toThrow('PLUGIN_DISABLE_FIRST');
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'DISABLED', storagePath: `native/${manifest.id}` },
      ]);
    await installer.uninstall(manifest.id, 1, manifest.id, false);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(tx.plugin.delete).toHaveBeenCalled();
  });
  it('deletes only the owned schema when explicitly requested', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { status: 'DISABLED', storagePath: `native/${manifest.id}` },
      ]);
    await installer.uninstall(manifest.id, 1, manifest.id, true);
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      'DROP SCHEMA plugin_support_center RESTRICT',
    );
    expect(
      tx.$executeRawUnsafe.mock.calls.every(
        ([sql]) => !sql.includes('CASCADE'),
      ),
    ).toBe(true);
  });
});
