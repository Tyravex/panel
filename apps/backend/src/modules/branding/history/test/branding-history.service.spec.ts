import { DEFAULT_PANEL_BRANDING } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { BrandingService } from '../../branding.service';
import { BrandingHistoryService } from '../branding-history.service';
import { brandingProtectedAssetReferences } from '../branding-history.references';
import type { Prisma } from '@prisma/client';

const id = 'cm12345678901234567890123';
const timestamp = new Date('2026-12-18T12:00:00.000Z');
const row = {
  ...DEFAULT_PANEL_BRANDING,
  id,
  reason: 'UPDATE',
  actorId: 7,
  restoredFromId: null,
  createdAt: timestamp,
  brandingUpdatedAt: timestamp,
};

describe('Branding history', () => {
  const findUnique = jest.fn();
  const findMany = jest.fn();
  const current = jest.fn();
  const update = jest.fn();
  const prisma = {
    panelBrandingHistory: { findUnique, findMany },
    panelBrandingSettings: { findUnique: current },
  };
  let service: BrandingHistoryService;
  beforeEach(() => {
    jest.resetAllMocks();
    findUnique.mockResolvedValue(row);
    findMany.mockResolvedValue([row]);
    current.mockResolvedValue({ updatedAt: timestamp });
    update.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    service = new BrandingHistoryService(
      prisma as unknown as PrismaService,
      { update } as unknown as BrandingService,
    );
  });
  it('uses a bounded descending keyset page and derives the current snapshot from the CAS version', async () => {
    findMany.mockResolvedValue([
      row,
      { ...row, id: 'cm00000000000000000000000', brandingUpdatedAt: null },
    ]);
    expect(await service.list({ limit: '1' })).toMatchObject({
      currentUpdatedAt: timestamp.toISOString(),
      nextCursor: id,
      items: [
        {
          id,
          isCurrent: true,
          branding: { updatedAt: timestamp.toISOString() },
        },
      ],
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 2,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
    await service.list({ cursor: id });
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        take: 31,
        where: {
          OR: [
            { createdAt: { lt: timestamp } },
            { createdAt: timestamp, id: { lt: id } },
          ],
        },
      }),
    );
  });
  it.each([
    { limit: '31' },
    { limit: '0' },
    { limit: '-1' },
    { limit: '1.5' },
    { limit: ['2'] },
    { cursor: '../../secret' },
    { cursor: ['invalid'] },
    { page: '1' },
    { sql: 'DROP' },
  ])(
    'rejects malformed or unbounded queries %p before database work',
    async (query) => {
      await expect(service.list(query)).rejects.toThrow(
        'INVALID_BRANDING_HISTORY',
      );
      expect(findMany).not.toHaveBeenCalled();
    },
  );
  it('rejects unknown cursors and missing restore entries', async () => {
    findUnique.mockResolvedValue(null);
    await expect(service.list({ cursor: id })).rejects.toThrow(
      'INVALID_BRANDING_HISTORY',
    );
    await expect(
      service.restore(id, { expectedUpdatedAt: null }, 7),
    ).rejects.toThrow('BRANDING_HISTORY_NOT_FOUND');
    expect(update).not.toHaveBeenCalled();
  });
  it('restores only persisted fields through normal validation, asset checks and CAS', async () => {
    await service.restore(
      id,
      { expectedUpdatedAt: timestamp.toISOString() },
      7,
    );
    expect(update).toHaveBeenCalledWith(
      {
        panelName: 'Tyravex',
        shortName: 'Tyravex',
        logoHash: null,
        iconHash: null,
        loginBackgroundHash: null,
        loginBackgroundDim: 65,
        footerLinks: DEFAULT_PANEL_BRANDING.footerLinks,
        expectedUpdatedAt: timestamp.toISOString(),
      },
      7,
      id,
    );
    update.mockRejectedValue(new Error('BRANDING_SETTINGS_CHANGED'));
    await expect(
      service.restore(id, { expectedUpdatedAt: null }, 7),
    ).rejects.toThrow('BRANDING_SETTINGS_CHANGED');
  });
  it.each([
    null,
    {},
    { expectedUpdatedAt: '2026-12-18' },
    { expectedUpdatedAt: null, panelName: 'Injected' },
    [],
  ])('rejects invalid restore bodies %p', async (input) => {
    await expect(service.restore(id, input, 7)).rejects.toThrow();
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
  it('reports pending schema migration instead of silently omitting history', async () => {
    findMany.mockRejectedValue({ code: 'P2021' });
    await expect(service.list({})).rejects.toThrow(
      'BRANDING_MIGRATION_REQUIRED',
    );
  });
  it('protects references of every asset kind from both current settings and all snapshots', async () => {
    current.mockResolvedValue({
      logoHash: 'current-logo',
      iconHash: null,
      loginBackgroundHash: 'current-bg',
    });
    findMany.mockResolvedValue([
      {
        logoHash: 'old-logo',
        iconHash: 'old-icon',
        loginBackgroundHash: 'old-bg',
      },
      { logoHash: 'current-logo', iconHash: null, loginBackgroundHash: null },
    ]);
    expect(
      await brandingProtectedAssetReferences(
        prisma as unknown as Prisma.TransactionClient,
      ),
    ).toEqual({
      logo: ['old-logo', 'current-logo'],
      icon: ['old-icon'],
      background: ['old-bg', 'current-bg'],
    });
    expect(findMany).toHaveBeenCalledWith({
      select: { logoHash: true, iconHash: true, loginBackgroundHash: true },
    });
  });
});
