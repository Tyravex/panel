import { ServiceOperationRecoveryService } from '../service-operation-recovery.service';

describe('service operation recovery', () => {
  function setup(
    options: {
      idle?: boolean;
      owner?: boolean;
      type?: string;
      status?: string;
      changedSession?: boolean;
      busy?: boolean;
      permissions?: string[];
    } = {},
  ) {
    const user = { findFirst: jest.fn().mockResolvedValue({ id: 7 }) };
    const serviceMember = {
      findUnique: jest.fn().mockResolvedValue(
        options.permissions
          ? {
              permissions: ['service:view', ...options.permissions],
              user: { isActive: true },
            }
          : null,
      ),
    };
    const service = {
      findFirst: jest
        .fn()
        .mockResolvedValue(options.owner === false ? null : { nodeId: 'node' }),
      findUnique: jest
        .fn()
        .mockResolvedValue({ userId: options.permissions ? 1 : 7 }),
    };
    const tx = {
      user,
      serviceMember,
      service,
      $queryRaw: jest.fn(),
      job: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'job',
            type: options.type ?? 'START',
            agentCommands: [
              { id: 'command', status: options.status ?? 'UNKNOWN' },
            ],
          },
        ]),
        update: jest.fn(),
      },
      agentCommand: {
        count: jest.fn().mockResolvedValue(options.busy ? 1 : 0),
      },
      serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) },
      adminAuditLog: { create: jest.fn() },
    };
    const prisma = {
      user,
      serviceMember,
      service,
      $transaction: (work: (db: typeof tx) => unknown) => work(tx),
    };
    const workspace = {
      execute: jest
        .fn()
        .mockResolvedValue({ lifecycleIdle: options.idle !== false }),
    };
    const agent = {
      getNodeSessionId: jest
        .fn()
        .mockReturnValueOnce('session')
        .mockReturnValue(options.changedSession ? 'new-session' : 'session'),
      getNodeCapabilities: jest
        .fn()
        .mockReturnValue(['service.lifecycle-reconcile.v1']),
    };
    return {
      tx,
      workspace,
      service: new ServiceOperationRecoveryService(
        prisma as never,
        workspace as never,
        agent as never,
      ),
    };
  }
  it('cancels tracking and preserves the unknown command without retrying it', async () => {
    const h = setup();
    await expect(h.service.reconcile(7, 'service')).resolves.toEqual({
      reconciled: true,
    });
    expect(h.tx.job.update).toHaveBeenCalledWith({
      where: { id: 'job' },
      data: {
        status: 'CANCELLED',
        finishedAt: expect.any(Date) as unknown,
        errorMessage: 'SERVICE_OPERATION_RECONCILED',
      },
    });
    expect(h.tx.adminAuditLog.create).toHaveBeenCalled();
  });
  it.each([
    { idle: false },
    { type: 'INSTALL' },
    { status: 'ACCEPTED' },
    { changedSession: true },
    { busy: true },
  ])('refuses unsafe recovery %j', async (options) => {
    const h = setup(options);
    await expect(h.service.reconcile(7, 'service')).rejects.toThrow();
    expect(h.tx.job.update).not.toHaveBeenCalled();
  });
  it('checks service access before contacting the agent', async () => {
    const h = setup({ owner: false });
    await expect(h.service.reconcile(7, 'service')).rejects.toThrow(
      'Service not found',
    );
    expect(h.workspace.execute).not.toHaveBeenCalled();
  });
  it('does not contact the agent for basic-only members', async () => {
    const h = setup({ permissions: [] });
    await expect(h.service.reconcile(7, 'service')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(h.workspace.execute).not.toHaveBeenCalled();
  });
  it('requires the matching power operation even when another power operation is allowed', async () => {
    const h = setup({ permissions: ['service:power:stop'] });
    await expect(h.service.reconcile(7, 'service')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(h.tx.job.update).not.toHaveBeenCalled();
  });
  it('rechecks the actor and concrete grant under the service lock after the probe', async () => {
    const h = setup({ permissions: ['service:power:start'] });
    h.workspace.execute.mockImplementation(() => {
      h.tx.serviceMember.findUnique.mockResolvedValue({
        permissions: ['service:view'],
        user: { isActive: true },
      });
      return Promise.resolve({ lifecycleIdle: true });
    });
    await expect(h.service.reconcile(7, 'service')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(h.tx.job.update).not.toHaveBeenCalled();
  });
  it('permits a delegated power operator without granting other service access', async () => {
    const h = setup({ permissions: ['service:power:start'] });
    await expect(h.service.reconcile(7, 'service')).resolves.toEqual({
      reconciled: true,
    });
  });
});
