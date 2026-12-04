import { AgentCommandsService } from '@/modules/nodes/transport/commands/agent-commands.service';
import { mapServiceInstallPayload } from '../service-install-payload.mapper';
describe('Queued service commands revalidate membership', () => {
  const scoped = {
    actorId: 2,
    ownerId: 1,
    required: 'service:power:start',
    administrative: false,
  };
  const tx = {
    user: { findFirst: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    agentCommand: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  const commands = new AgentCommandsService({
    $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
  } as never);
  beforeEach(() => {
    jest.resetAllMocks();
    tx.user.findFirst.mockResolvedValue({ id: 2 });
    tx.service.findUnique.mockResolvedValue({ userId: 1 });
    tx.serviceMember.findUnique.mockResolvedValue({
      permissions: ['service:view', 'service:power:start'],
      user: { isActive: true },
    });
    tx.agentCommand.findUnique.mockResolvedValue({
      job: {
        serviceId: 'service',
        installConfig: { _serviceAccess: scoped },
        scheduleRuns: [],
      },
    });
    tx.agentCommand.updateMany.mockResolvedValue({ count: 1 });
  });
  it('claims a command only while its original member grant remains valid', async () => {
    await expect(commands.claimSend('command', 'session')).resolves.toBe(true);
    tx.serviceMember.findUnique.mockResolvedValue(null);
    await expect(commands.claimSend('command', 'session')).rejects.toThrow(
      'not found',
    );
    expect(tx.agentCommand.updateMany).toHaveBeenCalledTimes(1);
  });
  it('rejects original-owner changes even if the account is still a member', async () => {
    tx.service.findUnique.mockResolvedValue({ userId: 99 });
    await expect(commands.claimSend('command', 'session')).rejects.toThrow(
      'ACCESS_REVOKED',
    );
    expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
  });
  it('never sends private authorization metadata in an agent snapshot', () => {
    const payload = mapServiceInstallPayload(
      {
        id: 'job',
        serviceId: 'service',
        type: 'INSTALL',
        installConfig: {
          formatVersion: 1,
          nodeId: 'node',
          egg: { id: 'egg', key: 'test', version: '1.0.0' },
          runtime: { image: 'node:22', startup: 'npm start' },
          resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
          variables: [],
          _serviceAccess: scoped,
        },
      },
      'node',
    );
    expect(payload).not.toHaveProperty('_serviceAccess');
    expect(JSON.stringify(payload)).not.toContain('actorId');
  });
  it('refuses a prepared owner command after the owner account is disabled', async () => {
    tx.agentCommand.findUnique.mockResolvedValue({
      job: {
        serviceId: 'service',
        installConfig: { _serviceAccess: { ...scoped, actorId: 1 } },
        scheduleRuns: [],
      },
    });
    tx.user.findFirst.mockResolvedValue(null);
    await expect(commands.claimSend('command', 'session')).rejects.toThrow(
      'ACTOR_ACCESS_REVOKED',
    );
    expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
    expect(tx.user.findFirst).toHaveBeenCalledWith({
      where: { id: 1, isActive: true },
      select: { id: true },
    });
  });
  it.each([
    ['service:power:start', 'service:manage:any'],
    ['service:software:manage', 'service:install:any'],
  ])(
    'rechecks the original administrative grant for %s',
    async (required, permission) => {
      tx.agentCommand.findUnique.mockResolvedValue({
        job: {
          serviceId: 'service',
          installConfig: {
            _serviceAccess: { ...scoped, administrative: true, required },
          },
          scheduleRuns: [],
        },
      });
      tx.user.findFirst.mockResolvedValue(null);
      await expect(commands.claimSend('command', 'session')).rejects.toThrow(
        'ACTOR_ACCESS_REVOKED',
      );
      expect(tx.user.findFirst).toHaveBeenCalledWith({
        where: {
          id: 2,
          isActive: true,
          AND: [
            {
              roles: {
                some: { role: { permissions: { some: { name: permission } } } },
              },
            },
          ],
        },
        select: { id: true },
      });
      expect(tx.agentCommand.updateMany).not.toHaveBeenCalled();
    },
  );
});
