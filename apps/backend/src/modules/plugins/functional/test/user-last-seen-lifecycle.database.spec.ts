import { randomUUID, createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { userLastSeenInitialMigration } from '@/plugins/user-last-seen/migrations/001-initial';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';
import { FunctionalPluginInstallerService } from '../functional-plugin-installer.service';
import { PluginLifecycleService } from '../../lifecycle/plugin-lifecycle.service';
import { lockNativePlugin } from '../native-plugin-registry';
import { userLastSeenDefinition } from '@/plugins/user-last-seen/definition';

const url = requireIntegrationDatabase();
describe('User Last Seen native lifecycle on isolated PostgreSQL', () => {
  const id = 'tyravex.user-last-seen';
  const permission = 'user-last-seen:read';
  const marker = randomUUID().replaceAll('-', '');
  const foreignTable = Prisma.raw(`public."uls_dependency_${marker}"`);
  const previousUrl = process.env.DATABASE_URL;
  let db: PrismaService;
  let installer: FunctionalPluginInstallerService;
  let lifecycle: PluginLifecycleService;
  let actor: number;
  let ownsNamespace = false;
  let createdOwner = false;
  let hadPermission = false;
  let ownerHadPermission = false;
  let ownerId: string;

  const registered = () => db.plugin.findUnique({ where: { id } });
  const ready = async () =>
    (
      await db.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('plugin_user_last_seen.logins') IS NOT NULL AS exists
  `
    )[0].exists;
  const cleanupPlugin = async () => {
    if (!ownsNamespace) return;
    await db.$transaction(async (tx) => {
      await lockNativePlugin(tx, id);
      await tx.$executeRaw(
        Prisma.sql`DROP TABLE IF EXISTS ${foreignTable} RESTRICT`,
      );
      await tx.plugin.deleteMany({
        where: { id, storagePath: `native/${id}` },
      });
      const schema = await tx.$queryRaw<Array<{ exists: boolean }>>`
        SELECT to_regnamespace('plugin_user_last_seen') IS NOT NULL AS exists
      `;
      if (schema[0].exists) await userLastSeenDefinition.removeData(tx);
    });
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    const namespace = await db.$queryRaw<Array<{ exists: boolean }>>`
      SELECT to_regnamespace('plugin_user_last_seen') IS NOT NULL AS exists
    `;
    if ((await registered()) || namespace[0].exists)
      throw new Error('User Last Seen fixture namespace already exists');
    ownsNamespace = true;
    const existingOwner = await db.role.findUnique({
      where: { name: 'Owner' },
      include: { permissions: true },
    });
    ownerHadPermission = !!existingOwner?.permissions.some(
      (row) => row.name === permission,
    );
    ownerId =
      existingOwner?.id ??
      (await db.role.create({ data: { name: 'Owner' } })).id;
    createdOwner = !existingOwner;
    hadPermission = !!(await db.permission.findUnique({
      where: { name: permission },
    }));
    actor = (
      await db.user.create({
        data: {
          username: `uls_lifecycle_${marker}`,
          email: `${marker}@uls.test.invalid`,
          password: 'test-fixture',
          isActive: true,
        },
      })
    ).id;
    installer = new FunctionalPluginInstallerService(db);
    lifecycle = new PluginLifecycleService(db);
  });
  afterEach(cleanupPlugin);
  afterAll(async () => {
    try {
      if (ownsNamespace) {
        await cleanupPlugin();
        if (actor) {
          await db.adminAuditLog.deleteMany({ where: { actorId: actor } });
          await db.user.delete({ where: { id: actor } });
        }
        if (ownerId && !ownerHadPermission)
          await db.role.update({
            where: { id: ownerId },
            data: { permissions: { disconnect: [{ name: permission }] } },
          });
        if (!hadPermission)
          await db.permission.deleteMany({ where: { name: permission } });
        if (createdOwner) await db.role.delete({ where: { id: ownerId } });
      }
    } finally {
      await db?.$disconnect();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });
  it('serializes competing installs and atomically registers schema, Owner permission and audit', async () => {
    const installs = await Promise.allSettled([
      installer.install(id, actor, id),
      installer.install(id, actor, id),
    ]);
    expect(
      installs.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      installs.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    expect(await registered()).toMatchObject({
      status: 'INSTALLED',
      type: 'INTEGRATION',
      storagePath: `native/${id}`,
      version: userLastSeenDefinition.manifest.version,
    });
    expect(await ready()).toBe(true);
    const owner = await db.role.findUniqueOrThrow({
      where: { id: ownerId },
      include: { permissions: true },
    });
    expect(owner.permissions.some((row) => row.name === permission)).toBe(true);
    expect(
      await db.adminAuditLog.count({
        where: {
          actorId: actor,
          action: 'PLUGIN_LOCAL_INSTALLED',
          targetId: id,
        },
      }),
    ).toBe(1);
    const indexes = await db.$queryRaw<
      Array<{ indexname: string }>
    >`SELECT indexname FROM pg_indexes WHERE schemaname='plugin_user_last_seen'`;
    expect(
      indexes.some((row) => row.indexname === 'user_last_seen_logins_recent'),
    ).toBe(true);
  });
  it('suspends effective grants while disabled or removed and preserves retained login history on reinstall', async () => {
    await installer.install(id, actor, id);
    const at = new Date('2026-12-04T10:00:00.000Z');
    await db.$executeRaw`INSERT INTO plugin_user_last_seen.logins(user_id,last_login_at) VALUES (${actor},${at})`;
    expect(
      await filterEnabledNativePermissions(db, ['user:read', permission]),
    ).toContain(permission);
    await expect(installer.uninstall(id, actor, id, false)).rejects.toThrow(
      'PLUGIN_DISABLE_FIRST',
    );
    await lifecycle.disable(id, actor);
    expect(
      await filterEnabledNativePermissions(db, ['user:read', permission]),
    ).toEqual(['user:read']);
    await installer.uninstall(id, actor, id, false);
    expect(await registered()).toBeNull();
    expect(await ready()).toBe(true);
    expect(await filterEnabledNativePermissions(db, [permission])).toEqual([]);
    await installer.install(id, actor, id);
    const rows = await db.$queryRaw<
      Array<{ last_login_at: Date }>
    >`SELECT last_login_at FROM plugin_user_last_seen.logins WHERE user_id=${actor}`;
    expect(rows[0].last_login_at.toISOString()).toBe(at.toISOString());
    const checksum = createHash('sha256')
      .update(userLastSeenInitialMigration.join('\n'))
      .digest('hex');
    expect(
      await db.$queryRaw`SELECT checksum FROM plugin_user_last_seen.migrations WHERE id='001_initial'`,
    ).toEqual([{ checksum }]);
  });
  it('rolls back data deletion if a foreign object depends on its table and uses no CASCADE', async () => {
    await installer.install(id, actor, id);
    await lifecycle.disable(id, actor);
    await db.$executeRaw(
      Prisma.sql`CREATE TABLE ${foreignTable} (user_id integer REFERENCES plugin_user_last_seen.logins(user_id))`,
    );
    await expect(installer.uninstall(id, actor, id, true)).rejects.toThrow();
    expect(await ready()).toBe(true);
    expect(await registered()).toMatchObject({ status: 'DISABLED' });
    await db.$executeRaw(Prisma.sql`DROP TABLE ${foreignTable} RESTRICT`);
    expect(await installer.uninstall(id, actor, id, true)).toMatchObject({
      dataRetained: false,
    });
    expect(await ready()).toBe(false);
    expect(await filterEnabledNativePermissions(db, [permission])).toEqual([]);
  });
  it('rejects a modified retained migration without registering the plugin or changing history', async () => {
    await installer.install(id, actor, id);
    await lifecycle.disable(id, actor);
    await installer.uninstall(id, actor, id, false);
    await db.$executeRaw`UPDATE plugin_user_last_seen.migrations SET checksum='changed' WHERE id='001_initial'`;
    await expect(installer.install(id, actor, id)).rejects.toThrow(
      'PLUGIN_MIGRATION_CHANGED',
    );
    expect(await registered()).toBeNull();
    expect(await ready()).toBe(true);
    expect(
      await db.$queryRaw`SELECT checksum FROM plugin_user_last_seen.migrations WHERE id='001_initial'`,
    ).toEqual([{ checksum: 'changed' }]);
  });
});
