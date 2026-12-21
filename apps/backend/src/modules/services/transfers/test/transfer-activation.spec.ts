import type { ServiceTransfer } from '@prisma/client';
import { awaitTransferOwnership } from '../transfer-activation';
describe('migration ownership activation', () => {
  const row = {
    sourceNodeId: 'source',
    targetNodeId: 'target',
  } as ServiceTransfer;
  it('requires an agent ownership confirmation even when both sockets are connected', async () => {
    const step = jest
      .fn()
      .mockResolvedValue({ authorized: true, activated: false });
    await expect(
      awaitTransferOwnership(
        row,
        { isNodeConnected: () => true } as never,
        () => Promise.resolve(),
        step,
      ),
    ).resolves.toBe(false);
    expect(step).toHaveBeenCalledWith(
      expect.stringMatching(/^target-ownership:/),
    );
  });
  it('recognizes a persisted activation after its final response was lost', async () => {
    await expect(
      awaitTransferOwnership(
        row,
        { isNodeConnected: () => true } as never,
        () => Promise.resolve(),
        () => Promise.resolve({ authorized: true, activated: true }),
      ),
    ).resolves.toBe(true);
  });
  it('does not continue on a mismatched target or revoked worker lease', async () => {
    await expect(
      awaitTransferOwnership(
        row,
        { isNodeConnected: () => true } as never,
        () => Promise.resolve(),
        () => Promise.resolve({ authorized: false }),
      ),
    ).rejects.toThrow('TRANSFER_BINDING_INVALID');
    const step = jest.fn();
    await expect(
      awaitTransferOwnership(
        row,
        { isNodeConnected: () => true } as never,
        () => Promise.reject(Error('TRANSFER_WORKER_CHANGED')),
        step,
      ),
    ).rejects.toThrow('TRANSFER_WORKER_CHANGED');
    expect(step).not.toHaveBeenCalled();
  });
});
