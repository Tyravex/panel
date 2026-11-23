import {
  createMigrationDatabase,
  migrationSql,
  serviceCutoverMigration,
} from '@/test/database/migration-database';

describe('Server to Service upgrade with real PostgreSQL data', () => {
  let database: Awaited<ReturnType<typeof createMigrationDatabase>>;
  beforeEach(async () => {
    database = await createMigrationDatabase();
    await database.client.query(`
      INSERT INTO "User" (id, username, email, password, "updatedAt") VALUES
        (1, 'owner', 'owner@example.invalid', 'fixture-hash', CURRENT_TIMESTAMP),
        (2, 'member', 'member@example.invalid', 'fixture-hash', CURRENT_TIMESTAMP),
        (3, 'other', 'other@example.invalid', 'fixture-hash', CURRENT_TIMESTAMP);
      INSERT INTO "Server" (id, name, "userId", status, cpu, ram, players, "createdAt")
        VALUES (10, 'Legacy workload', 1, 'online', 20, 512, 3, '2025-01-01');
      INSERT INTO "ServerMember" (id, "serverId", "userId", permissions, "createdAt", "updatedAt")
        VALUES ('old-member', 10, 2, ARRAY['server:view', 'server:files:read'], '2025-01-02', '2025-01-03');
      INSERT INTO "ServiceCategory" (id, key, name, "updatedAt") VALUES ('category', 'fixture', 'Fixture', CURRENT_TIMESTAMP);
    `);
  }, 30000);
  afterEach(async () => {
    await database?.close();
  });
  const migrate = async () =>
    database.client.query(await migrationSql(serviceCutoverMigration));
  const linkedService = async (ownerId = 1) =>
    database.client.query(
      `
    INSERT INTO "Service" (id, name, "userId", "categoryId", "serverId", "installStatus", "updatedAt")
    VALUES ('canonical-service', 'Canonical', $1, 'category', 10, 'INSTALLED', CURRENT_TIMESTAMP)
  `,
      [ownerId],
    );
  const expectAtomicFailure = async (message: string) => {
    await expect(migrate()).rejects.toThrow(message);
    await database.client.query('ROLLBACK');
    const state = (
      await database.client
        .query(`SELECT to_regclass('public."ServerMember"')::text AS legacy,
      to_regnamespace('tyravex_legacy_hosting')::text AS archive,
      (SELECT count(*)::int FROM "ServiceMember") AS members`)
    ).rows[0] as {
      legacy: string | null;
      archive: string | null;
      members: number;
    };
    expect(state.legacy).not.toBeNull();
    expect(state.archive).toBeNull();
    expect(state.members).toBe(0);
  };

  it('preserves ownership, membership dates and terminal job history without assuming installation', async () => {
    await database.client.query(
      `INSERT INTO "Job" (id, type, status, progress, "userId", "serverId") VALUES ('job', 'STOP', 'COMPLETED', 100, 1, 10)`,
    );
    await migrate();
    const row = (
      await database.client.query(
        `SELECT id, "userId", "installStatus", "createdAt"::text AS "createdAt" FROM "Service" WHERE id = 'legacy-service-10'`,
      )
    ).rows[0] as { userId: number; installStatus: string; createdAt: string };
    expect(row).toMatchObject({ userId: 1, installStatus: 'DRAFT' });
    expect(row.createdAt).toBe('2025-01-01 00:00:00');
    const member = (
      await database.client.query(
        'SELECT permissions, "userId", "createdAt"::text AS "createdAt" FROM "ServiceMember"',
      )
    ).rows[0] as { permissions: string[]; userId: number; createdAt: string };
    expect(member.permissions).toEqual(['service:files:read', 'service:view']);
    expect(member.userId).toBe(2);
    expect(member.createdAt).toBe('2025-01-02 00:00:00');
    const job = (
      await database.client.query('SELECT id, status, "serviceId" FROM "Job"')
    ).rows[0] as Record<string, unknown>;
    expect(job).toEqual({
      id: 'job',
      status: 'COMPLETED',
      serviceId: 'legacy-service-10',
    });
    const original = (
      await database.client.query(
        'SELECT status, cpu, ram, players FROM "tyravex_legacy_hosting"."Server"',
      )
    ).rows[0] as Record<string, unknown>;
    expect(original).toEqual({
      status: 'online',
      cpu: 20,
      ram: 512,
      players: 3,
    });
    expect(
      (
        await database.client.query(
          `SELECT to_regclass('public."Server"')::text AS table`,
        )
      ).rows[0],
    ).toEqual({ table: null });
  });

  it('reuses a linked service and merges only service-scoped grants without duplicate membership', async () => {
    await linkedService();
    await database.client.query(
      `INSERT INTO "ServiceMember" (id, "serviceId", "userId", permissions, "updatedAt") VALUES ('current-member', 'canonical-service', 2, ARRAY['service:console:view'], CURRENT_TIMESTAMP)`,
    );
    await migrate();
    const members = (
      await database.client.query(
        'SELECT id, "serviceId", permissions FROM "ServiceMember"',
      )
    ).rows as { id: string; serviceId: string; permissions: string[] }[];
    expect(members).toEqual([
      {
        id: 'current-member',
        serviceId: 'canonical-service',
        permissions: [
          'service:console:view',
          'service:files:read',
          'service:view',
        ],
      },
    ]);
    expect(
      (
        await database.client.query(
          'SELECT count(*)::int AS count FROM "Service"',
        )
      ).rows[0],
    ).toEqual({ count: 1 });
    expect(
      (await database.client.query('SELECT "installStatus" FROM "Service"'))
        .rows[0],
    ).toEqual({ installStatus: 'INSTALLED' });
  });

  it('does not create a redundant membership for an owner', async () => {
    await database.client.query('UPDATE "ServerMember" SET "userId" = 1');
    await migrate();
    expect(
      (
        await database.client.query(
          'SELECT count(*)::int AS count FROM "ServiceMember"',
        )
      ).rows[0],
    ).toEqual({ count: 0 });
    expect(
      (
        await database.client.query(
          'SELECT count(*)::int AS count FROM "tyravex_legacy_hosting"."ServerMember"',
        )
      ).rows[0],
    ).toEqual({ count: 1 });
  });

  it('archives retired role grants without granting broader global Service access', async () => {
    await database.client
      .query(`INSERT INTO "Role" (id, name) VALUES ('role', 'Fixture role');
      INSERT INTO "Permission" (id, name) VALUES ('old-permission', 'server:manage:any'), ('current-permission', 'service:view');
      INSERT INTO "_PermissionToRole" ("A", "B") VALUES ('old-permission', 'role'), ('current-permission', 'role')`);
    await migrate();
    const current = (
      await database.client.query(
        `SELECT p.name FROM "Permission" p JOIN "_PermissionToRole" r ON r."A" = p.id WHERE r."B" = 'role' ORDER BY p.name`,
      )
    ).rows as { name: string }[];
    expect(current).toEqual([{ name: 'service:view' }]);
    const archived = (
      await database.client.query(
        'SELECT "roleId", "permissionId" FROM "tyravex_legacy_hosting"."RolePermission"',
      )
    ).rows as Record<string, unknown>[];
    expect(archived).toContainEqual({
      roleId: 'role',
      permissionId: 'old-permission',
    });
  });

  it('rejects unknown or global grants rather than widening access', async () => {
    await database.client.query(
      `UPDATE "ServerMember" SET permissions = ARRAY['server:manage:any']`,
    );
    await expectAtomicFailure('Unsupported legacy membership permission');
  });
  it('rejects conflicting owners atomically', async () => {
    await linkedService(3);
    await expectAtomicFailure('owners differ');
  });
  it('rejects a generated identifier collision instead of linking an unrelated service', async () => {
    await database.client.query(
      `INSERT INTO "Service" (id, name, "categoryId", "updatedAt") VALUES ('legacy-service-10', 'Unrelated', 'category', CURRENT_TIMESTAMP)`,
    );
    await expectAtomicFailure('identifier is already in use');
  });
  it.each(['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'])(
    'requires reconciliation of a %s legacy job',
    async (status) => {
      await database.client.query(
        `INSERT INTO "Job" (id, type, status, "userId", "serverId") VALUES ('active', 'START', $1::"JobStatus", 1, 10)`,
        [status],
      );
      await expectAtomicFailure('Reconcile active legacy jobs');
    },
  );
  it('rolls back data and archive creation if a terminal job targets a different service', async () => {
    await linkedService();
    await database.client
      .query(`INSERT INTO "Service" (id, name, "categoryId", "updatedAt") VALUES ('different', 'Other', 'category', CURRENT_TIMESTAMP);
      INSERT INTO "Job" (id, type, status, "userId", "serverId", "serviceId") VALUES ('conflict', 'STOP', 'FAILED', 1, 10, 'different');`);
    await expectAtomicFailure('different canonical service');
  });
  it('rejects an unrelated service using the generated ID', async () => {
    await database.client.query(
      `INSERT INTO "Service" (id, name, "categoryId", "updatedAt") VALUES ('legacy-service-10', 'Collision', 'category', CURRENT_TIMESTAMP)`,
    );
    await expectAtomicFailure('identifier is already in use');
  });
});
