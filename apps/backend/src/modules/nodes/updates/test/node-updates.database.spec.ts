import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { AgentWebSocketLifecycle } from '../../transport/websocket/agent-websocket.lifecycle';
import { NodesService } from '../../nodes.service';
import { NodeTokenService } from '../../node-token.service';
import { NodeHeartbeatMonitorService } from '../../services/node-heartbeat-monitor.service';
import { NodeUpdatesService } from '../node-updates.service';
import { NodeUpdateWorkerService } from '../node-update-worker.service';
import { assertNodeNotUpdating } from '../node-update-reservation';
import { NodeUpdateInventoryService } from '../node-update-inventory.service';

const url = requireIntegrationDatabase();
describe('Node Agent update control plane on isolated PostgreSQL', () => {
  let db: PrismaService,
    nodeId: string,
    otherId: string,
    actorId: number,
    version: string;
  let updates: NodeUpdatesService, worker: NodeUpdateWorkerService;
  const workerId = randomUUID(),
    token = randomUUID(),
    marker = randomUUID();
  const notify = jest.fn().mockResolvedValue({});
  const release = {
    version: '1.0.1',
    tag: 'v1.0.1',
    url: 'https://github.com/Tyravex/agent/releases/tag/v1.0.1',
    publishedAt: new Date().toISOString(),
    notes: '',
    signedPackage: true,
  };
  const poll = () =>
    worker.poll(nodeId, {
      workerId,
      protocol: 1,
      platform: 'linux/amd64',
      version,
    });
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    actorId = (
      await db.user.create({
        data: {
          username: marker,
          email: `${marker}@example.invalid`,
          password: 'not-a-login-fixture',
        },
      })
    ).id;
    nodeId = (
      await db.node.create({
        data: {
          name: marker,
          tokenHash: new NodeTokenService().hashToken(token),
        },
      })
    ).id;
    otherId = (
      await db.node.create({
        data: { name: marker + '-other', tokenHash: marker },
      })
    ).id;
  });
  beforeEach(async () => {
    version = '1.0.0';
    notify.mockClear();
    await db.nodeAgentUpdateOperation.deleteMany({ where: { nodeId } });
    await db.nodeAgentUpdateState.upsert({
      where: { nodeId },
      create: { nodeId },
      update: {
        workerId: null,
        workerSeenAt: null,
        currentVersion: null,
        notifiedVersion: null,
        notifyUpdates: false,
      },
    });
    const transport = {
      getNodeAgentVersion: () => version,
      isNodeConnected: () => true,
    } as unknown as AgentWebSocketLifecycle;
    updates = new NodeUpdatesService(db, transport, {
      create: notify,
    } as unknown as NotificationsService);
    jest.spyOn(updates.releases, 'get').mockResolvedValue({
      latest: release,
      checkedAt: new Date().toISOString(),
      error: null,
    });
    worker = new NodeUpdateWorkerService(
      db,
      new NodesService(
        db,
        new NodeTokenService(),
        {} as NodeHeartbeatMonitorService,
      ),
      updates,
      transport,
    );
    await poll();
  });
  afterAll(async () => {
    await db.nodeAgentUpdateOperation.deleteMany({ where: { nodeId } });
    await db.adminAuditLog.deleteMany({ where: { actorId } });
    await db.node.deleteMany({ where: { id: { in: [nodeId, otherId] } } });
    await db.user.delete({ where: { id: actorId } });
    await db.$disconnect();
  });
  it('rejects invalid node credentials and cannot overwrite a live worker', async () => {
    await expect(worker.authenticate(nodeId, 'wrong')).rejects.toThrow();
    await expect(worker.authenticate(nodeId, token)).resolves.toBeUndefined();
    await expect(
      worker.poll(nodeId, {
        workerId: randomUUID(),
        protocol: 1,
        platform: 'linux/amd64',
        version,
      }),
    ).rejects.toThrow('AGENT_UPDATE_WORKER_CONFLICT');
  });
  it('paginates a public inventory without node credentials or per-node status writes', async () => {
    const inventory = new NodeUpdateInventoryService(db, updates, {
      getNodeAgentVersion: () => version,
      isNodeConnected: (id: string) => id === nodeId,
    } as unknown as AgentWebSocketLifecycle);
    const result = await inventory.list('1', marker);
    expect(result.total).toBe(2);
    expect(result.items.find((row) => row.id === nodeId)).toMatchObject({
      connected: true,
      workerConnected: true,
      currentVersion: '1.0.0',
      latestVersion: '1.0.1',
      updateAvailable: true,
    });
    expect(JSON.stringify(result)).not.toContain('tokenHash');
    expect(JSON.stringify(result)).not.toContain('workerId');
    expect((await inventory.list('2', marker)).items).toHaveLength(0);
    expect((await inventory.list('1', 'no-node-' + marker)).total).toBe(0);
    await expect(inventory.list('0')).rejects.toThrow(
      'AGENT_UPDATE_INVALID_SETTINGS',
    );
    await expect(inventory.list('1', ['invalid'])).rejects.toThrow(
      'AGENT_UPDATE_INVALID_SETTINGS',
    );
  });
  it('limits inventory pages to 25 nodes and preserves deterministic ordering', async () => {
    const prefix = 'inventory-' + marker + '-';
    await db.node.createMany({
      data: Array.from({ length: 26 }, (_, index) => ({
        name: prefix + String(index).padStart(2, '0'),
        tokenHash: prefix + index,
      })),
    });
    try {
      const inventory = new NodeUpdateInventoryService(db, updates, {
        getNodeAgentVersion: () => undefined,
        isNodeConnected: () => false,
      } as unknown as AgentWebSocketLifecycle);
      const first = await inventory.list('1', prefix),
        second = await inventory.list('2', prefix);
      expect(first.total).toBe(26);
      expect(first.items).toHaveLength(25);
      expect(second.items).toHaveLength(1);
      expect(first.items[0].name).toBe(prefix + '00');
      expect(second.items[0].name).toBe(prefix + '25');
      expect(second.items[0].currentVersion).toBeNull();
      expect(second.items[0].workerConnected).toBe(false);
      expect(
        await db.nodeAgentUpdateState.count({
          where: { node: { name: { startsWith: prefix } } },
        }),
      ).toBe(0);
    } finally {
      await db.node.deleteMany({ where: { name: { startsWith: prefix } } });
    }
  });
  it('admits only one concurrent request and keeps it across service recreation', async () => {
    const a = await updates.plan(nodeId),
      b = await updates.plan(nodeId);
    const results = await Promise.allSettled([
      updates.install(nodeId, a.token, actorId),
      updates.install(nodeId, b.token, actorId),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await updates.status(nodeId)).operations).toHaveLength(1);
    await expect(updates.install(otherId, a.token, actorId)).rejects.toThrow(
      'AGENT_UPDATE_PLAN_EXPIRED',
    );
    const restarted = new NodeUpdatesService(
      db,
      {
        getNodeAgentVersion: () => version,
        isNodeConnected: () => true,
      } as unknown as AgentWebSocketLifecycle,
      { create: notify } as unknown as NotificationsService,
    );
    jest
      .spyOn(restarted.releases, 'get')
      .mockResolvedValue({ latest: release, checkedAt: null, error: null });
    expect((await restarted.status(nodeId)).operations[0].status).toBe(
      'PENDING',
    );
  });
  it('blocks new mutations and confirms success only after matching reconnect', async () => {
    const plan = await updates.plan(nodeId);
    const operation = await updates.install(nodeId, plan.token, actorId);
    expect((await poll()).task?.id).toBe(operation.id);
    await expect(
      db.$transaction((tx) => assertNodeNotUpdating(tx, nodeId)),
    ).rejects.toThrow('NODE_AGENT_UPDATING');
    await expect(
      worker.report(otherId, operation.id, {
        workerId,
        phase: 'COMPLETED',
        progress: 100,
      }),
    ).rejects.toThrow('AGENT_UPDATE_OPERATION_MISMATCH');
    await expect(
      worker.report(nodeId, operation.id, {
        workerId,
        phase: 'COMPLETED',
        progress: 100,
      }),
    ).rejects.toThrow('AGENT_UPDATE_HEALTH_PENDING');
    version = '1.0.1';
    await worker.report(nodeId, operation.id, {
      workerId,
      phase: 'COMPLETED',
      progress: 100,
    });
    await expect(
      db.$transaction((tx) => assertNodeNotUpdating(tx, nodeId)),
    ).resolves.toBeUndefined();
    expect((await updates.status(nodeId)).operations[0]).toMatchObject({
      status: 'SUCCEEDED',
      progress: 100,
    });
    await worker.report(nodeId, operation.id, {
      workerId,
      phase: 'FAILED',
      progress: 0,
    });
    expect(
      (
        await db.nodeAgentUpdateOperation.findUniqueOrThrow({
          where: { id: operation.id },
        })
      ).status,
    ).toBe('SUCCEEDED');
  });
  it('retains the lock for stale or failed recovery until the same worker confirms rollback', async () => {
    const plan = await updates.plan(nodeId);
    const operation = await updates.install(nodeId, plan.token, actorId);
    await poll();
    await db.nodeAgentUpdateOperation.update({
      where: { id: operation.id },
      data: { updatedAt: new Date(Date.now() - 240000) },
    });
    expect((await updates.status(nodeId)).operations[0].status).toBe('UNKNOWN');
    await worker.report(nodeId, operation.id, {
      workerId,
      phase: 'FAILED',
      progress: 85,
      errorCode: 'ROLLBACK_FAILED',
    });
    await expect(
      db.$transaction((tx) => assertNodeNotUpdating(tx, nodeId)),
    ).rejects.toThrow('NODE_AGENT_UPDATING');
    await worker.report(nodeId, operation.id, {
      workerId,
      phase: 'ROLLED_BACK',
      progress: 100,
      errorCode: 'HEALTH_FAILED',
    });
    expect(
      (
        await db.nodeAgentUpdateOperation.findUniqueOrThrow({
          where: { id: operation.id },
        })
      ).status,
    ).toBe('FAILED');
    await expect(
      db.$transaction((tx) => assertNodeNotUpdating(tx, nodeId)),
    ).resolves.toBeUndefined();
  });
  it('does not reissue an expired queued installation', async () => {
    const plan = await updates.plan(nodeId);
    const operation = await updates.install(nodeId, plan.token, actorId);
    await db.nodeAgentUpdateOperation.update({
      where: { id: operation.id },
      data: { createdAt: new Date(Date.now() - 660000) },
    });
    expect((await poll()).task).toBeNull();
    expect(
      (
        await db.nodeAgentUpdateOperation.findUniqueOrThrow({
          where: { id: operation.id },
        })
      ).status,
    ).toBe('CANCELLED');
  });
  it('waits for live SFTP leases before claiming an already approved update', async () => {
    const plan = await updates.plan(nodeId);
    const operation = await updates.install(nodeId, plan.token, actorId);
    const category = await db.serviceCategory.create({
      data: {
        key: 'updates-' + marker,
        name: 'Isolated update fixture',
      },
    });
    const service = await db.service.create({
      data: {
        name: marker,
        nodeId,
        userId: actorId,
        categoryId: category.id,
      },
    });
    const credentialId = randomUUID();
    try {
      await db.serviceSftpCredential.create({
        data: {
          id: credentialId,
          serviceId: service.id,
          userId: actorId,
          label: 'in-flight fixture',
          secretHash: 'fixture',
          expiresAt: new Date(Date.now() + 60000),
          leaseId: randomUUID(),
          leaseUntil: new Date(Date.now() + 25000),
        },
      });
      expect((await poll()).task).toBeNull();
      expect(
        (
          await db.nodeAgentUpdateOperation.findUniqueOrThrow({
            where: { id: operation.id },
          })
        ).status,
      ).toBe('PENDING');
      await db.serviceSftpCredential.update({
        where: { id: credentialId },
        data: { leaseUntil: new Date(Date.now() - 1000) },
      });
      expect((await poll()).task?.id).toBe(operation.id);
    } finally {
      await db.service.delete({ where: { id: service.id } });
      await db.serviceCategory.delete({ where: { id: category.id } });
    }
  });
});
