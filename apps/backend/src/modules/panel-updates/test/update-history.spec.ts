import { PanelUpdateHistoryService } from '../panel-update-history.service';
import { PrismaService } from '@/prisma/prisma.service';
describe('Bounded panel update history', () => {
  const create = jest.fn(),
    findMany = jest.fn();
  const service = new PanelUpdateHistoryService({
    adminAuditLog: { create, findMany },
  } as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
  });
  it('stores check results in the audit trail without an actor or secrets', async () => {
    await service.record({
      result: 'SUCCESS',
      channel: 'testing',
      version: '1.0.0-rc.2',
      error: null,
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        action: 'PANEL_UPDATE_CHECKED',
        targetType: 'PANEL_SETTING',
        targetId: 'panel-updates',
        metadata: {
          result: 'SUCCESS',
          channel: 'testing',
          version: '1.0.0-rc.2',
          error: null,
        },
      },
    });
  });
  it.each([0, -1, 1.5, 10001, NaN])(
    'rejects invalid page %s before querying',
    async (page) => {
      await expect(service.list(page)).rejects.toThrow('INVALID_PAGE');
      expect(findMany).not.toHaveBeenCalled();
    },
  );
  it('paginates deterministically and returns only presentation fields', async () => {
    findMany.mockResolvedValue([
      {
        id: 'check-1',
        createdAt: new Date('2026-12-13T10:00:00Z'),
        metadata: { result: 'SUCCESS', channel: 'stable', version: '1.0.0' },
      },
    ]);
    expect(await service.list(2)).toEqual([
      {
        id: 'check-1',
        createdAt: '2026-12-13T10:00:00.000Z',
        result: 'SUCCESS',
        channel: 'stable',
        version: '1.0.0',
        error: null,
      },
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        where: {
          action: 'PANEL_UPDATE_CHECKED',
          targetType: 'PANEL_SETTING',
          targetId: 'panel-updates',
        },
      }),
    );
  });
});
