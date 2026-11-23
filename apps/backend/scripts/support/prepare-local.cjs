const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const {
  backend,
  directory,
  openLocalPanel,
  saveRun,
} = require('./local-panel-context.cjs');
const db = openLocalPanel();

async function main() {
  const journal = path.join(directory, 'run.json');
  if (
    fs.existsSync(journal) &&
    JSON.parse(fs.readFileSync(journal, 'utf8')).stage !== 'CLEANED'
  )
    throw Error('An owned test run already needs completion or cleanup');
  const stopFile = path.join(directory, 'stop-host');
  if (fs.existsSync(stopFile)) fs.unlinkSync(stopFile);
  await db.$connect();
  const before = JSON.parse(
    fs.readFileSync(path.join(directory, 'preflight.json'), 'utf8'),
  );
  const plugin = await db.plugin.findUnique({
    where: { id: 'tyravex.support-center' },
  });
  assert.equal(plugin?.storagePath, 'native/tyravex.support-center');
  assert.equal(
    plugin.status,
    'INSTALLED',
    'The existing plugin must already be enabled',
  );
  const admin = await db.user.findFirst({
    where: { isActive: true, roles: { some: { role: { name: 'Owner' } } } },
    select: { id: true },
  });
  assert.ok(
    admin,
    'An existing system Owner is required for the approved update audit',
  );
  const { FunctionalPluginInstallerService } = require(
    path.join(
      backend,
      'dist/src/modules/plugins/functional/functional-plugin-installer.service.js',
    ),
  );
  const installer = new FunctionalPluginInstallerService(db);
  const result =
    plugin.version === '0.3.0'
      ? plugin
      : await installer.upgrade(plugin.id, admin.id, plugin.id);
  assert.equal(result.version, '0.3.0');
  const after =
    await db.$queryRaw`SELECT id,md5(to_jsonb(s)::text) AS fingerprint FROM "Service" s ORDER BY id`;
  assert.deepEqual(after, before.services);
  const migrations =
    await db.$queryRaw`SELECT id,checksum FROM plugin_support_center.migrations ORDER BY id`;
  for (const old of before.migrations)
    assert.ok(
      migrations.some((m) => m.id === old.id && m.checksum === old.checksum),
    );
  assert.ok(migrations.some((m) => m.id === '004_reliability'));
  console.log(
    'PASS: Local Support Center upgraded to 0.3.0; old checksums and all existing service fingerprints preserved',
  );

  const runId = randomUUID();
  const prefix = `support_e2e_${runId.slice(0, 8)}`;
  const names = [
    'support:read',
    'support:manage',
    'support:access',
    'plugin:read',
    'node:read',
    'service:create',
    'service:read:any',
  ];
  const permissions = await db.permission.findMany({
    where: { name: { in: names } },
    select: { id: true, name: true },
  });
  assert.equal(
    permissions.length,
    names.length,
    `Missing catalog permissions: ${names.filter((name) => !permissions.some((permission) => permission.name === name)).join(', ')}`,
  );
  const password = await require(
    path.join(backend, 'node_modules/bcryptjs'),
  ).hash(randomUUID() + randomUUID(), 10);
  const created = await db.$transaction(async (tx) => {
    const owner = await tx.user.create({
      data: {
        username: `${prefix}_owner`,
        email: `${prefix}_owner@example.invalid`,
        password,
      },
    });
    const staff = await tx.user.create({
      data: {
        username: `${prefix}_staff`,
        email: `${prefix}_staff@example.invalid`,
        password,
      },
    });
    const role = await tx.role.create({
      data: {
        name: `Support E2E ${runId.slice(0, 8)}`,
        permissions: { connect: permissions.map(({ id }) => ({ id })) },
        users: { create: { userId: staff.id } },
      },
    });
    return {
      ownerId: owner.id,
      staffId: staff.id,
      roleId: role.id,
      ownerName: owner.username,
      staffName: staff.username,
    };
  });
  saveRun({
    kind: 'tyravex-support-live-validation',
    runId,
    prefix,
    ...created,
    sessionIds: [],
    serviceIds: [],
    stage: 'ACCOUNTS_READY',
  });
  console.log(
    'PASS: Created only two owned temporary accounts and a scoped test role; no credentials written to the test journal',
  );
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
