import { asyncFixture } from '@/common/test/async-fixture';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ServiceAccessService } from '../../access/service-access.service';
import { ServiceOperationsService } from '../service-operations.service';
import { setServiceDesiredState } from '../restart-policy.store';
import { ServiceSftpService } from '../../sftp/service-sftp.service';
import type { NodesService } from '@/modules/nodes/nodes.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

const url = requireIntegrationDatabase();
describe('runtime diagnostics and short-lived SFTP grants on isolated PostgreSQL', () => {
  const marker = randomUUID(),
    previous = process.env.DATABASE_URL,
    previousEndpoints = process.env.SERVICE_SFTP_ENDPOINTS;
  let db: PrismaService,
    operations: ServiceOperationsService,
    sftp: ServiceSftpService;
  let owner: number,
    member: number,
    outsider: number,
    id: string,
    node: string,
    category: string;
  const readPermissions = [
    'service:view',
    'service:operations:view',
    'service:sftp:connect',
    'service:sftp:read',
  ];
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    const user = async (label: string) =>
      (
        await db.user.create({
          data: {
            username: 'ops_' + label + '_' + marker,
            email: marker + '_' + label + '@test.invalid',
            password: 'test-fixture',
            isActive: true,
          },
        })
      ).id;
    owner = await user('owner');
    member = await user('member');
    outsider = await user('outsider');
    node = (
      await db.node.create({
        data: { name: 'ops_' + marker, tokenHash: marker },
      })
    ).id;
    category = (
      await db.serviceCategory.create({
        data: { key: 'ops_' + marker, name: 'Operations fixture' },
      })
    ).id;
    id = (
      await db.service.create({
        data: {
          name: 'Isolated runtime fixture',
          userId: owner,
          nodeId: node,
          categoryId: category,
          installStatus: 'INSTALLED',
          diskMb: 64,
        },
      })
    ).id;
    await db.serviceMember.create({
      data: { serviceId: id, userId: member, permissions: readPermissions },
    });
    process.env.SERVICE_SFTP_ENDPOINTS = JSON.stringify({
      [node]: {
        enabled: true,
        host: '127.0.0.1',
        port: 2022,
        hostKeyFingerprint: 'SHA256:' + 'a'.repeat(43),
      },
    });
    const nodes = {
      authenticateNode: jest.fn(
        asyncFixture((n: string, t: string) =>
          n === node && t === 'test-node-token' ? { id: node } : null,
        ),
      ),
    } as unknown as NodesService;
    const agent = {
      getNodeCapabilities: () => ['service.operations.v1', 'service.sftp.v1'],
    } as unknown as AgentWebSocketLifecycle;
    const access = new ServiceAccessService(db);
    operations = new ServiceOperationsService(db, access, nodes, agent);
    sftp = new ServiceSftpService(db, access, nodes, agent);
  });
  afterAll(async () => {
    try {
      await db.adminAuditLog.deleteMany({ where: { targetId: id } });
      await db.service.deleteMany({ where: { id } });
      await db.serviceCategory.deleteMany({ where: { id: category } });
      await db.node.deleteMany({ where: { id: node } });
      await db.notification.deleteMany({
        where: { userId: { in: [owner, member, outsider] } },
      });
      await db.user.deleteMany({
        where: { id: { in: [owner, member, outsider] } },
      });
    } finally {
      await db.$disconnect();
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
      if (previousEndpoints === undefined)
        delete process.env.SERVICE_SFTP_ENDPOINTS;
      else process.env.SERVICE_SFTP_ENDPOINTS = previousEndpoints;
    }
  });
  it('keeps new services unconfigured and read-only members unable to change policy', async () => {
    const view = await operations.read(member, id);
    expect(view.available).toBe(true);
    expect(view.canManage).toBe(false);
    expect(view.policy.version).toBe(0);
    await db.$transaction((tx) => setServiceDesiredState(tx, id, 'RUNNING'));
    expect((await operations.read(owner, id)).policy.version).toBe(0);
    const input = {
      enabled: true,
      maxAttempts: 3,
      initialDelaySeconds: 5,
      maxDelaySeconds: 30,
      resetAfterSeconds: 60,
      expectedVersion: 0,
    };
    await expect(operations.update(member, id, input)).rejects.toMatchObject({
      status: 403,
    });
    await expect(operations.read(outsider, id)).rejects.toMatchObject({
      status: 404,
    });
    const results = await Promise.allSettled([
      operations.update(owner, id, input),
      operations.update(owner, id, input),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await db.$transaction((tx) => setServiceDesiredState(tx, id, 'RUNNING'));
    const updated = (await operations.read(owner, id)).policy;
    expect(updated.desiredState).toBe('RUNNING');
    expect(updated.enabled).toBe(true);
  });
  it('accepts crash events idempotently and notifies the service owner once', async () => {
    const event = {
      id: randomUUID(),
      serviceId: id,
      kind: 'OOM_KILLED',
      occurredAt: new Date().toISOString(),
      exitCode: 137,
      oomKilled: true,
      manual: false,
      attempt: 1,
      code: 'OOM',
    };
    await operations.ingest(node, 'test-node-token', [event]);
    await operations.ingest(node, 'test-node-token', [event]);
    await expect(
      operations.ingest(node, 'test-node-token', [
        { ...event, kind: 'CRASHED' },
      ]),
    ).rejects.toMatchObject({ status: 409 });
    const another = await db.service.create({
      data: {
        name: 'Isolated collision fixture',
        nodeId: node,
        categoryId: category,
        userId: owner,
      },
    });
    try {
      await expect(
        operations.ingest(node, 'test-node-token', [
          { ...event, serviceId: another.id },
        ]),
      ).rejects.toMatchObject({ status: 409 });
    } finally {
      await db.service.delete({ where: { id: another.id } });
    }
    const rows = await db.$queryRaw<
      { count: bigint }[]
    >`SELECT count(*) FROM "ServiceRuntimeEvent" WHERE "id"=${event.id}`;
    expect(Number(rows[0].count)).toBe(1);
    expect(
      await db.notification.count({
        where: { userId: owner, content: { contains: event.id } },
      }),
    ).toBe(1);
    await expect(
      operations.ingest('other-node', 'test-node-token', [event]),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      operations.ingest(node, 'test-node-token', [
        { ...event, id: randomUUID(), code: 'TOKEN=should-never-be-stored' },
      ]),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('issues a secret only once and enforces a single per-service lease', async () => {
    const issued = await sftp.issue(owner, id, {
      label: 'isolated client',
      writable: false,
      secrets: false,
      ttlMinutes: 15,
    });
    const stored = await db.$queryRaw<
      { secretHash: string }[]
    >`SELECT "secretHash" FROM "ServiceSftpCredential" WHERE "id"=${issued.credential.id}`;
    expect(stored[0].secretHash).toHaveLength(64);
    expect(stored[0].secretHash).not.toContain(issued.password);
    expect(JSON.stringify(await sftp.read(owner, id))).not.toContain(
      issued.password,
    );
    const request = {
      id: issued.username,
      password: issued.password,
      leaseId: randomUUID(),
    };
    const first = await sftp.validate(node, 'test-node-token', request);
    expect(first).toMatchObject({
      serviceId: id,
      readable: true,
      writable: false,
      secrets: false,
      diskBytes: 64 * 1024 * 1024,
    });
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).resolves.toMatchObject({ serviceId: id });
    await expect(
      sftp.validate(node, 'test-node-token', {
        ...request,
        leaseId: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 409 });
    await sftp.revoke(owner, id, issued.credential.id);
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).rejects.toMatchObject({ status: 403 });
    const audits = await db.adminAuditLog.findMany({ where: { targetId: id } });
    expect(JSON.stringify(audits)).not.toContain(issued.password);
    await db.$executeRaw`UPDATE "ServiceSftpCredential" SET "leaseUntil"=NULL WHERE "serviceId"=${id}`;
  });
  it('refuses SFTP connections while the node updater owns the reservation', async () => {
    const issued = await sftp.issue(owner, id, {
      label: 'update exclusion fixture',
      writable: false,
      secrets: false,
      ttlMinutes: 15,
    });
    const operationId = randomUUID();
    await db.nodeAgentUpdateOperation.create({
      data: {
        id: operationId,
        nodeId: node,
        actorId: owner,
        workerId: randomUUID(),
        version: '1.0.1',
        previousVersion: '1.0.0',
        platform: 'linux/amd64',
        status: 'RUNNING',
      },
    });
    try {
      await expect(
        sftp.validate(node, 'test-node-token', {
          id: issued.username,
          password: issued.password,
          leaseId: randomUUID(),
        }),
      ).rejects.toThrow('NODE_AGENT_UPDATING');
      expect(
        (
          await db.serviceSftpCredential.findUniqueOrThrow({
            where: { id: issued.credential.id },
          })
        ).leaseUntil,
      ).toBeNull();
    } finally {
      await db.nodeAgentUpdateOperation.delete({ where: { id: operationId } });
      await sftp.revoke(owner, id, issued.credential.id);
    }
  });
  it('rechecks current ACL, account state and expiration on renewal', async () => {
    await expect(
      sftp.issue(member, id, {
        label: 'no write',
        writable: true,
        secrets: false,
        ttlMinutes: 15,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sftp.issue(member, id, {
        label: 'no secrets',
        writable: false,
        secrets: true,
        ttlMinutes: 15,
      }),
    ).rejects.toMatchObject({ status: 403 });
    const issued = await sftp.issue(member, id, {
      label: 'member readonly',
      writable: false,
      secrets: false,
      ttlMinutes: 15,
    });
    const request = {
      id: issued.username,
      password: issued.password,
      leaseId: randomUUID(),
    };
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).resolves.toMatchObject({ writable: false, secrets: false });
    await db.serviceMember.update({
      where: { serviceId_userId: { serviceId: id, userId: member } },
      data: { permissions: ['service:view'] },
    });
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sftp.revoke(member, id, issued.credential.id),
    ).rejects.toMatchObject({ status: 403 });
    await db.serviceMember.update({
      where: { serviceId_userId: { serviceId: id, userId: member } },
      data: { permissions: readPermissions },
    });
    await db.user.update({ where: { id: member }, data: { isActive: false } });
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).rejects.toMatchObject({ status: 403 });
    await db.user.update({ where: { id: member }, data: { isActive: true } });
    await db.$executeRaw`UPDATE "ServiceSftpCredential" SET "expiresAt"=CURRENT_TIMESTAMP-INTERVAL '1 second' WHERE "id"=${issued.username}`;
    await expect(
      sftp.validate(node, 'test-node-token', request),
    ).rejects.toMatchObject({ status: 403 });
    await db.$executeRaw`UPDATE "ServiceSftpCredential" SET "leaseUntil"=NULL WHERE "serviceId"=${id}`;
  });
  it('renews an administrative credential only while current global management permission exists', async () => {
    const permission = await db.permission.upsert({
      where: { name: 'service:manage:any' },
      create: { name: 'service:manage:any' },
      update: {},
    });
    const role = await db.role.create({
      data: {
        name: 'SftpFixture_' + marker,
        permissions: { connect: [{ id: permission.id }] },
      },
    });
    try {
      await db.userRole.create({ data: { userId: outsider, roleId: role.id } });
      const issued = await sftp.issue(
        outsider,
        id,
        {
          label: 'administrative fixture',
          writable: false,
          secrets: false,
          ttlMinutes: 15,
        },
        true,
      );
      const request = {
        id: issued.username,
        password: issued.password,
        leaseId: randomUUID(),
      };
      await expect(
        sftp.validate(node, 'test-node-token', request),
      ).resolves.toMatchObject({ serviceId: id });
      await db.userRole.deleteMany({
        where: { userId: outsider, roleId: role.id },
      });
      await expect(
        sftp.validate(node, 'test-node-token', request),
      ).rejects.toMatchObject({ status: 404 });
      await sftp.revoke(owner, id, issued.username);
    } finally {
      await db.userRole.deleteMany({ where: { roleId: role.id } });
      await db.role.delete({ where: { id: role.id } });
    }
  });
});
