import { ServiceOperationRecoveryService } from '../service-operation-recovery.service';

describe('service operation recovery', () => {
  function setup(options: { idle?: boolean; owner?: boolean; type?: string; status?: string; changedSession?: boolean; busy?: boolean } = {}) {
    const tx = {
      $queryRaw: jest.fn(), service: { findFirst: jest.fn().mockResolvedValue({ nodeId: 'node' }) },
      job: { findMany: jest.fn().mockResolvedValue([{ id: 'job', type: options.type ?? 'START', agentCommands: [{ id: 'command', status: options.status ?? 'UNKNOWN' }] }]), update: jest.fn() },
      agentCommand: { count: jest.fn().mockResolvedValue(options.busy ? 1 : 0) },
      serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) }, adminAuditLog: { create: jest.fn() },
    };
    const prisma = { service: { findFirst: jest.fn().mockResolvedValue(options.owner === false ? null : { nodeId: 'node' }) }, $transaction: jest.fn(fn => fn(tx)) };
    const workspace = { execute: jest.fn().mockResolvedValue({ lifecycleIdle: options.idle !== false }) };
    const agent = { getNodeSessionId: jest.fn().mockReturnValueOnce('session').mockReturnValue(options.changedSession ? 'new-session' : 'session'), getNodeCapabilities: jest.fn().mockReturnValue(['service.lifecycle-reconcile.v1']) };
    return { tx, workspace, service: new ServiceOperationRecoveryService(prisma as never, workspace as never, agent as never) };
  }
  it('cancels tracking and preserves the unknown command without retrying it', async () => {
    const h = setup(); await expect(h.service.reconcile(7, 'service')).resolves.toEqual({ reconciled: true });
    expect(h.tx.job.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', errorMessage: 'SERVICE_OPERATION_RECONCILED' }) }));
    expect(h.tx.adminAuditLog.create).toHaveBeenCalled();
  });
  it.each([{ idle: false }, { type: 'INSTALL' }, { status: 'ACCEPTED' }, { changedSession: true }, { busy: true }])('refuses unsafe recovery %j', async options => {
    const h = setup(options); await expect(h.service.reconcile(7, 'service')).rejects.toThrow(); expect(h.tx.job.update).not.toHaveBeenCalled();
  });
  it('checks ownership before contacting the agent', async () => {
    const h = setup({ owner: false }); await expect(h.service.reconcile(7, 'service')).rejects.toThrow('Service not found'); expect(h.workspace.execute).not.toHaveBeenCalled();
  });
});
