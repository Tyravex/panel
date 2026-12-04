import type { PrismaService } from '@/prisma/prisma.service';
import { ServiceJobsService } from '../service-jobs.service';

describe('Current service job view and operation rights', () => {
  let permissions: string[];
  const job = {
    id: 'job',
    type: 'START',
    status: 'RUNNING',
    progress: 50,
    queueJobId: 'private-queue',
    createdAt: new Date(),
    agentCommands: [
      {
        status: 'UNKNOWN',
        sessionId: 'private-session',
        sentAt: new Date(),
        acceptedAt: null,
      },
    ],
  };
  const db = {
    service: { findUnique: jest.fn(), findFirst: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    job: { findFirst: jest.fn(), findMany: jest.fn() },
  };
  const service = new ServiceJobsService(
    db as unknown as PrismaService,
    {} as never,
    {} as never,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    permissions = ['service:view'];
    db.service.findUnique.mockResolvedValue({ userId: 1 });
    db.service.findFirst.mockResolvedValue({ id: 'service' });
    db.serviceMember.findUnique.mockImplementation(() =>
      Promise.resolve({
        permissions: [...permissions],
        user: { isActive: true },
      }),
    );
    db.job.findFirst.mockResolvedValue(job);
    db.job.findMany.mockResolvedValue([
      {
        id: 'job',
        type: 'INSTALL',
        status: 'FAILED',
        progress: 0,
        errorMessage: 'SERVICE_INSTALL_VOLUME_NOT_EMPTY',
      },
    ]);
  });
  it('keeps only progress and status for a basic viewer without querying command metadata', async () => {
    const result = await service.getActive(2, 'service');
    expect(result).toMatchObject({
      status: 'RUNNING',
      progress: 50,
      canCancel: false,
      canReconcile: false,
    });
    for (const field of ['queueJobId', 'agentCommands', 'outcomeUnknown'])
      expect(result).not.toHaveProperty(field);
    const [query] = db.job.findFirst.mock.calls[0] as [
      {
        select: Record<string, unknown>;
      },
    ];
    expect(query.select.agentCommands).toBe(false);
    expect(query.select.queueJobId).toBe(false);
    expect(await service.getOwnerHistory(2, 'service')).toEqual([
      { id: 'job', type: 'INSTALL', status: 'FAILED', progress: 0 },
    ]);
  });
  it('only offers recovery for the matching power operation and never returns command internals', async () => {
    permissions.push('service:power:stop');
    expect((await service.getActive(2, 'service'))?.canReconcile).toBe(false);
    permissions.push('service:power:start');
    const result = await service.getActive(2, 'service');
    expect(result?.canReconcile).toBe(true);
    expect(JSON.stringify(result)).not.toContain('private-');
  });
  it('disables detailed actions when the grant is revoked during the database read', async () => {
    permissions.push('service:power:start');
    db.job.findFirst.mockImplementation(() => {
      permissions = ['service:view'];
      return Promise.resolve(job);
    });
    expect(await service.getActive(2, 'service')).toMatchObject({
      canReconcile: false,
      canCancel: false,
    });
    expect(await service.getActive(2, 'service')).not.toHaveProperty(
      'outcomeUnknown',
    );
  });
  it('rejects delivery when membership is revoked during the database read', async () => {
    db.job.findFirst.mockImplementation(() => {
      db.serviceMember.findUnique.mockResolvedValue(null);
      return Promise.resolve(job);
    });
    await expect(service.getActive(2, 'service')).rejects.toThrow(
      'Service not found',
    );
  });
});
