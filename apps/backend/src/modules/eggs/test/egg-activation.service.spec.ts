import { EggsService } from '../eggs.service';

describe('Egg availability without approval', () => {
  function setup(status = 'ENABLED', approvalStatus = 'PENDING') {
    const egg = {
      id: 'egg',
      key: 'bot',
      version: '1.0.0',
      repositoryId: 'repo',
      isEnabled: false,
      approvalStatus,
      repository: { status },
      updatedAt: new Date(),
    };
    const tx = {
      egg: {
        findUnique: jest.fn().mockResolvedValue(egg),
        update: jest.fn().mockResolvedValue({ ...egg, isEnabled: true }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'repo' }]),
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    return { tx, service: new EggsService(db as never) };
  }
  it.each(['PENDING', 'REJECTED', 'APPROVED'])(
    'ignores legacy approval %s when enabling a validated definition',
    async (status) => {
      const { service, tx } = setup('ENABLED', status);
      await service.setEggStatus(7, 'egg', true);
      expect(tx.egg.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { isEnabled: true } }),
      );
    },
  );
  it('continues blocking a disabled repository', async () => {
    const { service, tx } = setup('DISABLED');
    await expect(service.setEggStatus(7, 'egg', true)).rejects.toThrow(
      'repository',
    );
    expect(tx.egg.update).not.toHaveBeenCalled();
  });
});
