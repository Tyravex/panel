import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { TransferPlanService } from '../transfer-plan.service';
import { TransferWorkerService } from '../transfer-worker.service';
import { TransferTransportService } from '../transfer-transport.service';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import { assertTransferIdle } from '../transfer-reservation';

const url = requireIntegrationDatabase();
describe('node transfers on disposable PostgreSQL', () => {
  const marker = randomUUID(),
    previous = {
      url: process.env.DATABASE_URL,
      key: process.env.SERVICE_ENVIRONMENT_KEY,
    };
  let db: PrismaService,
    plans: TransferPlanService,
    actor: number,
    outsider: number,
    source: string,
    target: string,
    category: string,
    egg: string,
    repository: string,
    role: string,
    serviceId: string;
  let sameEngine = false,
    failVerify = false;
  const actions: string[] = [];
  const agent = {
    isNodeConnected: () => true,
    getNodeCapabilities: () => ['service.transfer.v1'],
    disconnectNode: jest.fn(),
  };
  const fakeTransport = {
    execute: jest.fn(
      async (
        _transferId: string,
        nodeId: string,
        _step: string,
        input: Record<string, unknown>,
      ) => {
        // Keep the fixture asynchronous like the real session-bound RPC transport.
        await Promise.resolve();
        actions.push(String(input.action));
        if (input.action === 'inspect' || input.action === 'probe')
          return {
            engineId: sameEngine ? 'same' : nodeId,
            architecture: 'x86_64',
            os: 'linux',
            stateExists: nodeId === source,
            memoryBytes: 16 * 1024 ** 3,
            cpuCount: 8,
            resticAvailable: true,
            state: {
              serviceId,
              nodeId: source,
              configuration: {
                nodeId: source,
                serviceId,
                project: { kind: 'nodejs' },
              },
            },
          };
        if (input.action === 'export')
          return {
            backup: {
              bytes: 3,
              id: randomUUID(),
              scope: 'volume',
              sha256: 'a'.repeat(64),
            },
          };
        if (input.action === 'read')
          return {
            offset: 0,
            contentBase64: Buffer.from('abc').toString('base64'),
          };
        if (input.action === 'write') return { offset: 3 };
        if (input.action === 'verify') return { verified: !failVerify };
        if (input.action === 'restore') return { restored: true };
        if (input.action === 'adopt') return { adopted: true, running: false };
        if (input.action === 'authorize')
          return { authorized: true, activated: false };
        if (input.action === 'activate')
          return { activated: true, running: false };
        if (input.action === 'abort') return { aborted: true };
        if (input.action === 'release') return { released: true };
        if (input.action === 'cleanup') return { cleaned: true };
        return { prepared: true, stopped: true };
      },
    ),
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.SERVICE_ENVIRONMENT_KEY = 'cd'.repeat(32);
    db = new PrismaService();
    await db.$connect();
    const user = async (label: string) =>
      (
        await db.user.create({
          data: {
            username: marker + label,
            email: marker + label + '@example.invalid',
            password: 'not-a-login',
          },
        })
      ).id;
    actor = await user('actor');
    outsider = await user('outsider');
    await db.permission.upsert({
      where: { name: 'service:read:any' },
      create: { name: 'service:read:any' },
      update: {},
    });
    role = (
      await db.role.create({
        data: {
          name: marker,
          permissions: {
            connect: [
              { name: 'service:migrate:any' },
              { name: 'service:read:any' },
            ],
          },
        },
      })
    ).id;
    await db.userRole.create({ data: { userId: actor, roleId: role } });
    source = (
      await db.node.create({
        data: {
          name: marker + 'source',
          tokenHash: marker + 'source',
          connectionHost: '127.0.0.1',
        },
      })
    ).id;
    target = (
      await db.node.create({
        data: {
          name: marker + 'target',
          tokenHash: marker + 'target',
          connectionHost: '127.0.0.2',
        },
      })
    ).id;
    category = (
      await db.serviceCategory.create({ data: { key: marker, name: marker } })
    ).id;
    repository = (
      await db.eggRepository.create({
        data: { name: marker, url: 'https://example.invalid/' + marker },
      })
    ).id;
    egg = (
      await db.egg.create({
        data: {
          key: marker,
          version: '1.0.0',
          name: marker,
          repositoryId: repository,
          manifest: {
            id: marker,
            network: { mode: 'none', ports: [], dns: { mode: 'none' } },
          },
          isEnabled: true,
        },
      })
    ).id;
    plans = new TransferPlanService(db, fakeTransport as never, agent as never);
  });
  beforeEach(async () => {
    sameEngine = false;
    failVerify = false;
    actions.length = 0;
    fakeTransport.execute.mockClear();
    const row = await db.service.create({
      data: {
        name: marker,
        categoryId: category,
        userId: actor,
        nodeId: source,
        eggId: egg,
        installStatus: 'INSTALLED',
        memoryMb: 128,
        cpuPercent: 50,
        diskMb: 128,
      },
    });
    serviceId = row.id;
    await db.serviceEggConfiguration.create({
      data: {
        serviceId,
        sourceType: 'FILES',
        runtimeVersion: '22',
        environmentEncrypted: encryptServiceEnvironment(serviceId, {
          TOKEN: 'not-a-real-secret',
        }),
      },
    });
  });
  afterEach(async () => {
    if (serviceId) {
      await db.serviceTransfer.deleteMany({ where: { serviceId } });
      await db.adminAuditLog.deleteMany({ where: { targetId: serviceId } });
      await db.service.delete({ where: { id: serviceId } });
    }
    await db.nodePortPool.deleteMany({ where: { nodeId: target } });
    await db.egg.update({
      where: { id: egg },
      data: {
        manifest: {
          id: marker,
          network: { mode: 'none', ports: [], dns: { mode: 'none' } },
        },
      },
    });
  });
  afterAll(async () => {
    try {
      await db.egg.delete({ where: { id: egg } });
      await db.eggRepository.delete({ where: { id: repository } });
      await db.serviceCategory.delete({ where: { id: category } });
      await db.node.deleteMany({ where: { id: { in: [source, target] } } });
      await db.role.delete({ where: { id: role } });
      await db.user.deleteMany({ where: { id: { in: [actor, outsider] } } });
      await db.$disconnect();
    } finally {
      for (const [key, value] of Object.entries({
        DATABASE_URL: previous.url,
        SERVICE_ENVIRONMENT_KEY: previous.key,
      })) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
  const preview = async () =>
    plans.preview(actor, serviceId, {
      targetNodeId: target,
      copyBackups: false,
      expectedUpdatedAt: (
        await db.service.findUniqueOrThrow({ where: { id: serviceId } })
      ).updatedAt.toISOString(),
    });
  it('preview does not move the service, reserve ports or leak environment', async () => {
    const plan = await preview();
    expect(plan.status).toBe('PREPARED');
    expect(JSON.stringify(plan)).not.toContain('not-a-real-secret');
    expect(await db.nodePortReservation.count({ where: { serviceId } })).toBe(
      0,
    );
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).nodeId,
    ).toBe(source);
    expect(actions).toEqual(['inspect', 'probe']);
    await db.servicePortAllocation.create({
      data: { serviceId, nodeId: source, hostPort: 26000 },
    });
    await expect(preview()).rejects.toThrow(
      'TRANSFER_ADDITIONAL_PORTS_UNSUPPORTED',
    );
  });
  it('rejects source and target pointing to the same Docker engine', async () => {
    sameEngine = true;
    await expect(preview()).rejects.toThrow('TRANSFER_SAME_DOCKER_ENGINE');
    expect(
      (await db.serviceTransfer.findFirstOrThrow({ where: { serviceId } }))
        .status,
    ).toBe('FAILED');
  });
  it('rejects unprivileged actors and expired or stale plans', async () => {
    await db.role.update({
      where: { id: role },
      data: { permissions: { disconnect: { name: 'service:read:any' } } },
    });
    try {
      await expect(plans.view(actor, serviceId)).rejects.toThrow(
        'SERVICE_ACTOR_ACCESS_REVOKED',
      );
    } finally {
      await db.role.update({
        where: { id: role },
        data: { permissions: { connect: { name: 'service:read:any' } } },
      });
    }
    await expect(plans.view(outsider, serviceId)).rejects.toThrow(
      'SERVICE_ACTOR_ACCESS_REVOKED',
    );
    const plan = await preview();
    await db.serviceTransfer.update({
      where: { id: plan.id },
      data: { expiresAt: new Date(0) },
    });
    await expect(
      plans.apply(actor, serviceId, plan.id, { confirmation: marker }),
    ).rejects.toThrow();
    const fresh = await preview();
    await db.service.update({
      where: { id: serviceId },
      data: { name: 'changed' },
    });
    await expect(
      plans.apply(actor, serviceId, fresh.id, { confirmation: 'changed' }),
    ).rejects.toThrow('TRANSFER_REVISION_CHANGED');
  });
  it('allows only one concurrent apply and keeps uncertain transfers fenced', async () => {
    const a = await preview(),
      b = await preview();
    const results = await Promise.allSettled([
      plans.apply(actor, serviceId, a.id, { confirmation: marker }),
      plans.apply(actor, serviceId, b.id, { confirmation: marker }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    await db.serviceTransfer.updateMany({
      where: { serviceId, status: 'QUEUED' },
      data: { status: 'UNKNOWN', phase: 'RECOVERY_REQUIRED' },
    });
    await expect(
      db.$transaction((tx) => assertTransferIdle(tx, serviceId)),
    ).rejects.toThrow('SERVICE_TRANSFER_ACTIVE');
    const now = new Date(Date.now() + 10);
    await db.serviceTransfer.createMany({
      data: Array.from({ length: 51 }, () => ({
        id: randomUUID(),
        serviceId,
        actorId: actor,
        sourceNodeId: source,
        targetNodeId: target,
        status: 'FAILED',
        expectedRevision: now,
        plan: {},
        expiresAt: now,
        createdAt: now,
      })),
    });
    const view = await plans.view(actor, serviceId);
    expect(view.history).toHaveLength(50);
    expect(view.active?.status).toBe('UNKNOWN');
  });
  it('copies and verifies before switching assignment; the target is left stopped', async () => {
    const plan = await preview();
    await plans.apply(actor, serviceId, plan.id, { confirmation: marker });
    const worker = new TransferWorkerService(
      db,
      fakeTransport as never,
      plans,
      agent as never,
    );
    await worker.tick();
    const stored = await db.serviceTransfer.findUniqueOrThrow({
      where: { id: plan.id },
    });
    expect(stored.status).toBe('COMPLETED');
    expect(stored.copiedBytes).toBe(3n);
    expect(stored.cutoverAt).not.toBeNull();
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).nodeId,
    ).toBe(target);
    expect(actions.indexOf('verify')).toBeLessThan(actions.indexOf('activate'));
    expect(actions).not.toContain('start');
    await expect(
      plans.control(actor, serviceId, plan.id, 'cancel'),
    ).rejects.toThrow();
  });
  it('reserves destination ports without releasing the source, then switches both atomically', async () => {
    await db.egg.update({
      where: { id: egg },
      data: {
        manifest: {
          id: marker,
          network: {
            mode: 'required',
            ports: [
              {
                name: 'game',
                protocol: 'tcp',
                containerPort: 25565,
                hostOffset: 0,
                purpose: 'game',
              },
            ],
            dns: { mode: 'address' },
          },
        },
      },
    });
    await db.servicePortAllocation.create({
      data: { serviceId, nodeId: source, hostPort: 25565 },
    });
    await db.nodePortPool.create({
      data: {
        nodeId: target,
        startPort: 25565,
        endPort: 25566,
        protocol: 'tcp',
      },
    });
    const plan = await preview();
    expect(plan.targetPorts[0].hostPort).toBe(25565);
    await plans.apply(actor, serviceId, plan.id, { confirmation: marker });
    expect(
      (
        await db.servicePortAllocation.findUniqueOrThrow({
          where: { serviceId },
        })
      ).nodeId,
    ).toBe(source);
    expect(
      await db.nodePortReservation.count({
        where: { serviceId, nodeId: target },
      }),
    ).toBe(1);
    await new TransferWorkerService(
      db,
      fakeTransport as never,
      plans,
      agent as never,
    ).tick();
    expect(
      (await db.serviceTransfer.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('COMPLETED');
    expect(
      (
        await db.servicePortAllocation.findUniqueOrThrow({
          where: { serviceId },
        })
      ).nodeId,
    ).toBe(target);
    expect(
      await db.nodePortReservation.count({
        where: { serviceId, nodeId: source },
      }),
    ).toBe(0);
  });
  it('retains the source assignment on validation failure and safely cancels staging', async () => {
    const plan = await preview();
    await plans.apply(actor, serviceId, plan.id, { confirmation: marker });
    failVerify = true;
    const worker = new TransferWorkerService(
      db,
      fakeTransport as never,
      plans,
      agent as never,
    );
    await worker.tick();
    expect(
      (await db.serviceTransfer.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('UNKNOWN');
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).nodeId,
    ).toBe(source);
    expect(actions).not.toContain('activate');
    await plans.control(actor, serviceId, plan.id, 'cancel');
    await worker.tick();
    expect(
      (await db.serviceTransfer.findUniqueOrThrow({ where: { id: plan.id } }))
        .status,
    ).toBe('CANCELLED');
    expect(actions.slice(-3)).toEqual(['abort', 'release', 'cleanup']);
  });
  it('binds RPC claims and results to the current node session; conflicting retries are rejected', async () => {
    const plan = await preview();
    const id = randomUUID();
    await db.serviceTransferCommand.create({
      data: {
        id,
        transferId: plan.id,
        step: 'source-inspect',
        nodeId: source,
        sessionId: 'session',
        expiresAt: new Date(Date.now() + 60000),
        requestEncrypted: encryptServiceEnvironment('transfer:' + serviceId, {
          payload: JSON.stringify({
            requestId: id,
            serviceId,
            operation: 'transfer.inspect',
          }),
        }),
      },
    });
    const transport = new TransferTransportService(
      db,
      { authenticateNode: () => Promise.resolve(true) } as never,
      {
        isCurrentNodeSession: (_node: string, session: string) =>
          session === 'session',
      } as never,
    );
    await expect(
      transport.request(target, 'token', id, 'session'),
    ).rejects.toThrow();
    await expect(
      transport.request(source, 'token', id, 'old'),
    ).rejects.toThrow();
    await expect(
      transport.request(source, 'token', id, 'session'),
    ).resolves.toMatchObject({ requestId: id });
    await expect(
      transport.request(source, 'token', id, 'session'),
    ).rejects.toThrow('TRANSFER_COMMAND_ALREADY_CLAIMED');
    await expect(
      transport.result(source, 'token', id, 'session', {
        ok: true,
        data: { checked: true },
      }),
    ).resolves.toEqual({ accepted: true });
    await expect(
      transport.result(source, 'token', id, 'session', {
        ok: true,
        data: { checked: true },
      }),
    ).resolves.toEqual({ accepted: true });
    await expect(
      transport.result(source, 'token', id, 'session', {
        ok: true,
        data: { checked: false },
      }),
    ).rejects.toThrow('TRANSFER_RESULT_CONFLICT');
  });
});
