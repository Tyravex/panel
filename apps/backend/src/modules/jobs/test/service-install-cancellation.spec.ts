import { testMatch } from '@/common/test/matchers';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import { ServiceInstallCancellationService } from '../service-install-cancellation.service';

describe('Unsent installation cancellation', () => {
  const tx = {
    $queryRaw: jest.fn(),
    job: { findUnique: jest.fn(), updateMany: jest.fn() },
    agentCommand: { updateMany: jest.fn() },
    service: { updateMany: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const prisma = { $transaction: (run: (db: typeof tx) => unknown) => run(tx) };
  const cancellation = new ServiceInstallCancellationService(
    prisma as unknown as PrismaService,
  );
  const command = {
    status: 'PREPARED',
    sentAt: null,
    acceptedAt: null,
    sessionId: null,
  };
  const job = (agentCommands = [] as (typeof command)[]) => ({
    id: 'job-1',
    type: 'INSTALL',
    status: 'PENDING',
    serverId: null,
    queueJobId: null,
    agentCommands,
    progress: 0,
    createdAt: new Date(),
  });
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 'exists' }]);
    tx.job.findUnique.mockResolvedValue(job());
    tx.agentCommand.updateMany.mockResolvedValue({ count: 0 });
    tx.job.updateMany.mockResolvedValue({ count: 1 });
  });
  it('cancels a local job without deleting service data and audits the action', async () => {
    await expect(
      cancellation.cancel(1, 'service-1', 'job-1'),
    ).resolves.toMatchObject({ id: 'job-1', status: 'CANCELLED' });
    expect(tx.job.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ status: 'CANCELLED' }),
      }),
    );
    expect(tx.service.updateMany).toHaveBeenCalledWith({
      where: { id: 'service-1', installStatus: 'INSTALLING' },
      data: { installStatus: 'DRAFT' },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          actorId: 1,
          action: 'SERVICE_INSTALL_CANCELLED_BEFORE_SEND',
        }),
      }),
    );
  });
  it('retires every PREPARED command with a CAS before cancelling the job', async () => {
    tx.job.findUnique.mockResolvedValue(job([command]));
    tx.agentCommand.updateMany.mockResolvedValue({ count: 1 });
    await cancellation.cancel(1, 'service-1', 'job-1');
    expect(tx.agentCommand.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        where: {
          jobId: 'job-1',
          status: 'PREPARED',
          sentAt: null,
          acceptedAt: null,
          sessionId: null,
        },
      }),
    );
  });
  it('refuses cancellation if dispatch wins the CAS race', async () => {
    tx.job.findUnique.mockResolvedValue(job([command]));
    await expect(
      cancellation.cancel(1, 'service-1', 'job-1'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.job.updateMany).not.toHaveBeenCalled();
    expect(tx.service.updateMany).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it.each(['SENT', 'ACCEPTED', 'UNKNOWN', 'COMPLETED', 'FAILED'])(
    'protects %s commands',
    async (status) => {
      tx.job.findUnique.mockResolvedValue(job([{ ...command, status }]));
      await expect(
        cancellation.cancel(1, 'service-1', 'job-1'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
    },
  );
  it.each([
    { status: 'RUNNING' },
    { status: 'CANCELLED' },
    { queueJobId: 'legacy-queue' },
    { type: 'START' },
  ])('protects non-cancellable job %j', async (change) => {
    tx.job.findUnique.mockResolvedValue({ ...job(), ...change });
    await expect(
      cancellation.cancel(1, 'service-1', 'job-1'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
  });
  it('rejects a PREPARED record carrying evidence of a prior send', async () => {
    tx.job.findUnique.mockResolvedValue(
      job([{ ...command, sentAt: new Date() } as unknown as typeof command]),
    );
    await expect(
      cancellation.cancel(1, 'service-1', 'job-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('requires the job to belong to the requested service', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: 'service-1' }])
      .mockResolvedValueOnce([]);
    await expect(
      cancellation.cancel(1, 'service-1', 'other-job'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
  });
});
