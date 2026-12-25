import { testMatch } from '@/common/test/matchers';
import { EggsService } from '../eggs.service';

describe('Egg version deletion', () => {
  function setup(used = 0) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'repo' }]),
      egg: {
        findUnique: jest.fn().mockResolvedValue({ repositoryId: 'repo' }),
        delete: jest.fn().mockResolvedValue({
          name: 'Discord Bot',
          key: 'bot',
          version: '1.0.0',
        }),
      },
      service: { count: jest.fn().mockResolvedValue(used) },
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    return { tx, service: new EggsService(db as never) };
  }
  it('blocks deletion when even one service references the version', async () => {
    const { tx, service } = setup(1);
    await expect(service.remove(7, 'egg')).rejects.toThrow('EGG_IN_USE');
    expect(tx.egg.delete).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it('deletes only the requested unused version and records the actor', async () => {
    const { tx, service } = setup();
    await expect(service.remove(7, 'egg')).resolves.toEqual({ removed: true });
    expect(tx.egg.delete).toHaveBeenCalledWith({ where: { id: 'egg' } });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({
        actorId: 7,
        action: 'EGG_REMOVED',
        targetId: 'egg',
        metadata: { name: 'Discord Bot', key: 'bot', version: '1.0.0' },
      }),
    });
  });
});
