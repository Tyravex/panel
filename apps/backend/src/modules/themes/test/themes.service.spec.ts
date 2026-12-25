import { testMatch } from '@/common/test/matchers';
import { ThemesService } from '../themes.service';
import { baseThemeTokens } from '../theme-tokens';
import type { PrismaService } from '@/prisma/prisma.service';
describe('Theme availability and fallback', () => {
  const prisma = {
    themeSettings: { findUnique: jest.fn() },
    panelTheme: { findFirst: jest.fn(), findMany: jest.fn() },
    user: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
  };
  let service: ThemesService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new ThemesService(prisma as unknown as PrismaService);
    prisma.themeSettings.findUnique.mockResolvedValue({
      defaultThemeId: 'plugin-theme',
    });
    prisma.panelTheme.findFirst.mockResolvedValue(null);
    prisma.panelTheme.findMany.mockResolvedValue([]);
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      selectedThemeId: 'disabled-theme',
    });
  });
  it('uses the built-in palette if the default plugin is disabled or missing', async () => {
    expect(await service.defaultTheme()).toMatchObject({
      id: 'tyravex-default',
      tokens: baseThemeTokens,
    });
    expect(prisma.panelTheme.findFirst).toHaveBeenCalledWith({
      where: testMatch.objectContaining({
        isEnabled: true,
        OR: [{ pluginId: null }, { plugin: { status: 'INSTALLED' } }],
      }),
    });
  });
  it('ignores a saved selection which is no longer published', async () =>
    expect((await service.available(42)).effective.id).toBe('tyravex-default'));
  it('rejects unavailable theme selections before writing', async () => {
    await expect(service.select(42, { themeId: 'private' })).rejects.toThrow();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
  it('updates only the authenticated account', async () => {
    await service.select(42, { themeId: null });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 42 },
      data: { selectedThemeId: null },
    });
  });
  it('rejects forged account fields', async () => {
    await expect(
      service.select(42, { themeId: null, userId: 7 }),
    ).rejects.toThrow();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
