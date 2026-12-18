import {
  DEFAULT_PANEL_BRANDING,
  createDefaultPanelFooterLinks,
} from '@shared/types';
import { BrandingService } from '../branding.service';
import { PrismaService } from '@/prisma/prisma.service';
import { BrandingAssetStore } from '../assets/branding-asset.store';

describe('Panel branding settings', () => {
  const findUnique = jest.fn();
  const upsert = jest.fn<Promise<unknown>, [Record<string, unknown>]>();
  const audit = jest.fn<Promise<unknown>, [Record<string, unknown>]>();
  const assertExists = jest.fn();
  const historyFind = jest.fn();
  const historyCreate = jest.fn<Promise<unknown>, [Record<string, unknown>]>();
  const tx = {
    panelBrandingSettings: { findUnique, upsert },
    adminAuditLog: { create: audit },
    panelBrandingHistory: { findFirst: historyFind, create: historyCreate },
    $queryRaw: jest.fn(),
  };
  const prisma = {
    panelBrandingSettings: { findUnique },
    $transaction: jest.fn((callback: (client: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  let service: BrandingService;
  const row = {
    panelName: 'Nebula',
    logoHash: null,
    iconHash: null,
    updatedAt: new Date('2026-11-25T12:00:00.000Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    findUnique.mockResolvedValue(null);
    upsert.mockResolvedValue(row);
    historyFind.mockResolvedValue(null);
    historyCreate.mockResolvedValue({});
    service = new BrandingService(
      prisma as unknown as PrismaService,
      { assertExists } as unknown as BrandingAssetStore,
    );
  });
  it('does not rewrite identical links after PostgreSQL reorders JSON object keys', async () => {
    const stored = {
      ...row,
      panelName: 'Tyravex',
      shortName: 'Tyravex',
      footerLinks: createDefaultPanelFooterLinks().map(({ kind, url }) => ({
        url,
        kind,
      })),
    };
    findUnique.mockResolvedValue(stored);
    await service.update(
      {
        panelName: 'Tyravex',
        shortName: 'Tyravex',
        footerLinks: createDefaultPanelFooterLinks(),
        logoHash: null,
        iconHash: null,
        expectedUpdatedAt: row.updatedAt.toISOString(),
      },
      42,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
    expect(historyCreate).not.toHaveBeenCalled();
  });

  it('uses default branding before the first configuration', async () => {
    expect(await service.publicSettings()).toEqual(DEFAULT_PANEL_BRANDING);
  });
  it('creates a standard panel with filled defaults when an older client omits optional fields', async () => {
    await service.update(
      {
        panelName: 'Tyravex',
        logoHash: null,
        iconHash: null,
        expectedUpdatedAt: null,
      },
      42,
    );
    expect(upsert.mock.calls[0][0]).toMatchObject({
      create: {
        shortName: 'Tyravex',
        footerLinks: createDefaultPanelFooterLinks(),
      },
    });
  });
  it('keeps explicit empty values empty on subsequent reads and saves', async () => {
    const empty = { ...row, shortName: null, footerLinks: [] };
    findUnique.mockResolvedValue(empty);
    expect(await service.adminSettings()).toMatchObject({
      shortName: null,
      footerLinks: [],
    });
    await service.update(
      {
        panelName: 'Updated company',
        logoHash: null,
        iconHash: null,
        expectedUpdatedAt: row.updatedAt.toISOString(),
      },
      42,
    );
    expect(upsert.mock.calls[0][0]).toMatchObject({
      update: { shortName: null, footerLinks: [] },
    });
  });
  it('preserves the current identity publicly while the optional extension migration is pending', async () => {
    findUnique
      .mockRejectedValueOnce({ code: 'P2022' })
      .mockResolvedValueOnce(row);
    expect(await service.publicSettings()).toMatchObject({
      panelName: 'Nebula',
      shortName: null,
      footerLinks: [],
    });
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it('coalesces simultaneous public reads and caches the result', async () => {
    findUnique.mockResolvedValue(row);
    const values = await Promise.all(
      Array.from({ length: 100 }, () => service.publicSettings()),
    );
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(values.every((value) => value.panelName === 'Nebula')).toBe(true);
    await service.publicSettings();
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('keeps login usable while reporting the required migration to administrators', async () => {
    findUnique.mockRejectedValue({ code: 'P2021' });
    expect(await service.publicSettings()).toEqual(DEFAULT_PANEL_BRANDING);
    await expect(service.adminSettings()).rejects.toThrow(
      'BRANDING_MIGRATION_REQUIRED',
    );
    findUnique.mockRejectedValue(new Error('Connection failed'));
    await expect(service.adminSettings()).rejects.toThrow('Connection failed');
  });

  it('atomically saves the name and audit record, then refreshes public branding', async () => {
    await service.publicSettings();
    const saved = await service.update(
      {
        panelName: 'Nebula',
        logoHash: null,
        iconHash: null,
        expectedUpdatedAt: null,
      },
      42,
    );
    expect(saved).toMatchObject({ panelName: 'Nebula', showPoweredBy: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(audit.mock.calls[0][0]).toMatchObject({
      data: {
        actorId: 42,
        action: 'PANEL_BRANDING_CHANGED',
      },
    });
    expect(await service.publicSettings()).toEqual(saved);
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(historyCreate.mock.calls).toHaveLength(2);
    expect(historyCreate.mock.calls[0][0]).toMatchObject({
      data: {
        reason: 'INITIAL',
        panelName: 'Tyravex',
        brandingUpdatedAt: null,
        footerLinks: createDefaultPanelFooterLinks(),
      },
    });
    expect(historyCreate.mock.calls[1][0]).toMatchObject({
      data: {
        reason: 'UPDATE',
        panelName: 'Nebula',
        actorId: 42,
      },
    });
  });

  it('keeps the previous identity on the first write after upgrade and appends subsequent restores', async () => {
    findUnique.mockResolvedValue(row);
    const body = {
      panelName: 'Changed',
      logoHash: null,
      iconHash: null,
      expectedUpdatedAt: row.updatedAt.toISOString(),
    };
    await service.update(body, 42);
    expect(historyCreate.mock.calls[0][0]).toMatchObject({
      data: {
        reason: 'INITIAL',
        panelName: row.panelName,
        brandingUpdatedAt: row.updatedAt,
      },
    });
    historyCreate.mockClear();
    historyFind.mockResolvedValue({ id: 'existing-history' });
    await service.update(body, 42, 'saved-version');
    expect(historyCreate).toHaveBeenCalledTimes(1);
    expect(historyCreate.mock.calls[0][0]).toMatchObject({
      data: {
        reason: 'RESTORE',
        restoredFromId: 'saved-version',
        actorId: 42,
      },
    });
    expect(audit.mock.calls[1][0]).toMatchObject({
      data: { metadata: { restoredFromId: 'saved-version' } },
    });
  });

  it('validates assets only after the serialization lock and leaves cache unchanged if history cannot persist', async () => {
    const order: string[] = [];
    tx.$queryRaw.mockImplementation(() => {
      order.push('lock');
      return Promise.resolve([]);
    });
    assertExists.mockImplementation(() => {
      order.push('asset');
      return Promise.resolve();
    });
    historyCreate.mockRejectedValueOnce({ code: 'P2021' });
    await expect(
      service.update(
        {
          panelName: 'New',
          logoHash: 'a'.repeat(64),
          iconHash: null,
          expectedUpdatedAt: null,
        },
        42,
      ),
    ).rejects.toThrow('BRANDING_MIGRATION_REQUIRED');
    expect(order).toEqual(['lock', 'asset']);
    expect(await service.publicSettings()).toEqual(DEFAULT_PANEL_BRANDING);
    expect(audit).not.toHaveBeenCalled();
  });

  it('rejects a stale write without changing settings or audit history', async () => {
    findUnique.mockResolvedValue(row);
    await expect(
      service.update(
        {
          panelName: 'Other',
          logoHash: null,
          iconHash: null,
          expectedUpdatedAt: null,
        },
        42,
      ),
    ).rejects.toThrow('BRANDING_SETTINGS_CHANGED');
    expect(upsert).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it('verifies asset references and cannot hide attribution for a custom name', async () => {
    const hash = 'a'.repeat(64);
    upsert.mockResolvedValue({ ...row, logoHash: hash, iconHash: hash });
    const result = await service.update(
      {
        panelName: 'Nebula',
        logoHash: hash,
        iconHash: hash,
        expectedUpdatedAt: null,
      },
      42,
    );
    expect(assertExists.mock.calls).toEqual([
      ['logo', hash],
      ['icon', hash],
    ]);
    expect(result).toMatchObject({
      showPoweredBy: true,
      logoUrl: `/branding/assets/logo/${hash}`,
      iconUrl: `/branding/assets/icon/${hash}`,
    });
    await expect(
      service.update(
        {
          panelName: 'Nebula',
          logoHash: null,
          iconHash: null,
          expectedUpdatedAt: null,
          showPoweredBy: false,
        },
        42,
      ),
    ).rejects.toThrow('INVALID_BRANDING_SETTINGS');
  });

  it('restores default attribution when the original name is restored', async () => {
    findUnique.mockResolvedValue({ ...row, panelName: 'Tyravex' });
    expect(await service.adminSettings()).toMatchObject({
      showPoweredBy: false,
    });
  });
  it.each([
    { shortName: 'Hosting' },
    { logoHash: 'a'.repeat(64) },
    { iconHash: 'b'.repeat(64) },
    { loginBackgroundHash: 'c'.repeat(64) },
  ])(
    'keeps attribution for other branding changes after restoring the standard name: %p',
    async (customization) => {
      findUnique.mockResolvedValue({
        ...row,
        panelName: 'Tyravex',
        ...customization,
      });
      expect(await service.adminSettings()).toMatchObject({
        showPoweredBy: true,
      });
    },
  );
  it('does not count missing or standard short names as custom branding', async () => {
    for (const shortName of [undefined, null, '', 'Tyravex', ' TYRAVEX ']) {
      findUnique.mockResolvedValue({ ...row, panelName: 'Tyravex', shortName });
      expect(await service.adminSettings()).toMatchObject({
        showPoweredBy: false,
      });
    }
  });
});
