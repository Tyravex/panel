const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const {
  openLocalPanel,
  readRun,
  saveRun,
  directory,
} = require('./local-panel-context.cjs');
const db = openLocalPanel();

function docker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8', shell: false });
  if (result.status !== 0)
    throw Error(`Owned Docker cleanup failed: ${args[0]} ${args[1]}`);
  return result.stdout.trim();
}

async function main() {
  const run = readRun();
  assert.notEqual(run.stage, 'CLEANED', 'The owned test run is already clean');
  const baseline = JSON.parse(
    fs.readFileSync(path.join(directory, 'preflight.json'), 'utf8'),
  );
  for (const id of run.serviceIds)
    assert.ok(!baseline.services.some((service) => service.id === id));
  const services = await db.service.findMany({
    where: { id: { in: run.serviceIds } },
    select: { id: true, name: true, userId: true, nodeId: true },
  });
  for (const service of services) {
    assert.equal(service.userId, run.ownerId);
    assert.equal(service.nodeId, run.nodeId);
    assert.equal(service.name, `${run.prefix}_service`);
  }
  assert.equal(
    await db.job.count({
      where: {
        serviceId: { in: run.serviceIds },
        status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
      },
    }),
    0,
    'Do not clean up jobs that may still execute',
  );
  assert.equal(
    await db.serviceWorkspaceOperation.count({
      where: {
        serviceId: { in: run.serviceIds },
        status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
      },
    }),
    0,
    'Do not clean up active workspace commands',
  );
  const role = await db.role.findUnique({
    where: { id: run.roleId },
    include: { users: true },
  });
  assert.equal(role.name, `Support E2E ${run.runId.slice(0, 8)}`);
  assert.ok(role.users.every((member) => member.userId === run.staffId));
  for (const [id, username] of [
    [run.ownerId, run.ownerName],
    [run.staffId, run.staffName],
  ])
    assert.equal(
      (await db.user.findUnique({ where: { id }, select: { username: true } }))
        .username,
      username,
    );

  let removedContainers = 0,
    removedVolumes = 0,
    removedStateFiles = 0;
  for (const serviceId of run.serviceIds) {
    const ids = docker([
      'container',
      'ls',
      '--all',
      '--filter',
      `label=dev.tyravex.service=${serviceId}`,
      '--format',
      '{{.ID}}',
    ])
      .split(/\r?\n/)
      .filter(Boolean);
    for (const id of ids) {
      const labels = JSON.parse(
        docker([
          'container',
          'inspect',
          '--format',
          '{{json .Config.Labels}}',
          id,
        ]),
      );
      assert.equal(labels['dev.tyravex.managed'], 'true');
      assert.equal(labels['dev.tyravex.service'], serviceId);
      assert.equal(labels['dev.tyravex.node'], run.nodeId);
      assert.equal(
        docker(['container', 'inspect', '--format', '{{.State.Running}}', id]),
        'false',
        'The test must never start the application',
      );
      docker(['container', 'rm', id]);
      removedContainers++;
    }
    const volumes = docker([
      'volume',
      'ls',
      '--filter',
      `label=dev.tyravex.service=${serviceId}`,
      '--format',
      '{{.Name}}',
    ])
      .split(/\r?\n/)
      .filter(Boolean);
    for (const volume of volumes) {
      const labels = JSON.parse(
        docker(['volume', 'inspect', '--format', '{{json .Labels}}', volume]),
      );
      assert.equal(labels['dev.tyravex.managed'], 'true');
      assert.equal(labels['dev.tyravex.service'], serviceId);
      assert.equal(labels['dev.tyravex.node'], run.nodeId);
      docker(['volume', 'rm', volume]);
      removedVolumes++;
    }
    const root = path.resolve('D:/GitHub/Tyravex/agent/local-data/services');
    const file = path.resolve(root, `${serviceId}.json`);
    assert.equal(path.dirname(file), root);
    if (fs.existsSync(file)) {
      assert.equal(fs.lstatSync(file).isSymbolicLink(), false);
      const state = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(state.serviceId, serviceId);
      assert.equal(state.nodeId, run.nodeId);
      fs.unlinkSync(file);
      removedStateFiles++;
    }
  }
  await db.$transaction(async (tx) => {
    const jobs = await tx.job.findMany({
      where: { serviceId: { in: run.serviceIds }, userId: run.ownerId },
      select: { id: true },
    });
    const ids = jobs.map((job) => job.id);
    await tx.agentCommand.deleteMany({
      where: { serviceId: { in: run.serviceIds }, jobId: { in: ids } },
    });
    await tx.job.deleteMany({
      where: { id: { in: ids }, userId: run.ownerId },
    });
    await tx.service.deleteMany({
      where: { id: { in: run.serviceIds }, userId: run.ownerId },
    });
    // Remove only notifications provably tied to the new test ticket, including queue recipients.
    if (run.ticketId)
      await tx.notification.deleteMany({
        where: {
          content: {
            startsWith: 'tyravex:support:v1:',
            contains: `"ticketId":"${run.ticketId}"`,
          },
        },
      });
    await tx.notification.deleteMany({
      where: { userId: { in: [run.ownerId, run.staffId] } },
    });
    await tx.session.deleteMany({
      where: { userId: { in: [run.ownerId, run.staffId] } },
    });
    await tx.user.deleteMany({
      where: {
        id: { in: [run.ownerId, run.staffId] },
        username: { startsWith: run.prefix },
      },
    });
    await tx.role.delete({ where: { id: run.roleId } });
  });
  const after =
    await db.$queryRaw`SELECT id,md5(to_jsonb(s)::text) AS fingerprint FROM "Service" s ORDER BY id`;
  assert.deepEqual(after, baseline.services);
  assert.equal(
    await db.user.count({ where: { id: { in: [run.ownerId, run.staffId] } } }),
    0,
  );
  assert.equal(await db.role.count({ where: { id: run.roleId } }), 0);
  assert.equal(
    await db.session.count({
      where: { userId: { in: [run.ownerId, run.staffId] } },
    }),
    0,
  );
  const migrations =
    await db.$queryRaw`SELECT id,checksum FROM plugin_support_center.migrations ORDER BY id`;
  assert.ok(migrations.some((migration) => migration.id === '004_reliability'));
  run.stage = 'CLEANED';
  run.cleanedAt = new Date().toISOString();
  run.cleanup = {
    removedContainers,
    removedVolumes,
    removedStateFiles,
    existingServicesUnchanged: true,
  };
  saveRun(run);
  console.log(JSON.stringify({ passed: true, ...run.cleanup }));
  console.log(
    'PASS: Removed only owned temporary accounts, sessions, role, service, jobs and notifications; the three existing services match their original fingerprints',
  );
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
