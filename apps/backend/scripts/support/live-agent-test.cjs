const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const {
  openLocalPanel,
  readRun,
  saveRun,
  tokenFor,
  request,
} = require('./local-panel-context.cjs');
const db = openLocalPanel();
const pause = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function denied(operation, label) {
  let failure;
  try {
    await operation();
  } catch (error) {
    failure = error;
  }
  assert.ok(failure && [403, 404].includes(failure.status), label);
}

async function main() {
  const run = readRun();
  assert.notEqual(
    run.stage,
    'AGENT_TEST_PASSED',
    'This run has already passed; clean up its owned resources',
  );
  const staff = await tokenFor(db, run.staffId, run),
    owner = await tokenFor(db, run.ownerId, run);
  const live = await request('GET', `/nodes/${run.nodeId}/capabilities`, staff);
  assert.equal(live.connected, true);
  for (const name of [
    'service.workspace.v1',
    'service.install.v2',
    'service.project-files.v1',
  ])
    assert.ok(live.capabilities.includes(name));
  const egg = await db.egg.findFirst({
    where: {
      key: 'tyravex.universal.nodejs',
      isEnabled: true,
      repository: { status: 'ENABLED' },
    },
    select: { id: true },
  });
  assert.ok(egg, 'An enabled universal Node.js Egg is required');
  let serviceId = run.serviceIds[0];
  if (!serviceId) {
    const service = await request('POST', '/admin/services', staff, {
      name: `${run.prefix}_service`,
      userId: run.ownerId,
      nodeId: run.nodeId,
      categoryKey: 'other',
      eggId: egg.id,
      profileId: 'javascript',
      sourceType: 'FILES',
      memoryMb: 256,
      cpuPercent: 10,
      diskMb: 256,
    });
    serviceId = service.id;
    assert.ok(serviceId);
    run.serviceIds.push(serviceId);
    run.stage = 'SERVICE_CREATED';
    saveRun(run);
  }
  const service = await db.service.findUnique({ where: { id: serviceId } });
  assert.equal(service.userId, run.ownerId);
  assert.equal(service.name, `${run.prefix}_service`);
  if (
    service.installStatus === 'DRAFT' ||
    (service.installStatus === 'FAILED' &&
      process.argv.includes('--retry-owned-failed-install'))
  ) {
    const compatibility = await request(
      'GET',
      `/services/${serviceId}/installation-readiness`,
      owner,
    );
    assert.equal(
      compatibility.ready,
      true,
      `Installation blockers: ${JSON.stringify(compatibility.blockers)}`,
    );
    await request('POST', `/services/${serviceId}/jobs`, owner, {
      type: 'INSTALL',
    });
    run.installJobId = (
      await db.job.findFirst({
        where: { serviceId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
    ).id;
    saveRun(run);
    console.log(
      'PASS: Requested installation only for the new owned service; application startup was not requested',
    );
  }
  let installed = false;
  for (let attempt = 0; attempt < 180; attempt++) {
    const current = await db.service.findUnique({
      where: { id: serviceId },
      select: { installStatus: true },
    });
    if (current.installStatus === 'INSTALLED') {
      installed = true;
      break;
    }
    if (current.installStatus === 'FAILED') {
      const failure = await db.job.findFirst({
        where: {
          serviceId,
          ...(run.installJobId ? { id: run.installJobId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: { status: true, errorMessage: true },
      });
      if (failure?.status === 'FAILED')
        throw Error(
          `Owned test installation failed: ${failure.errorMessage ?? 'unknown'}`,
        );
    }
    if (attempt % 15 === 0)
      console.log(`WAIT: Owned test installation ${current.installStatus}`);
    await pause(1000);
  }
  assert.equal(
    installed,
    true,
    'The owned test environment must finish installation',
  );
  console.log('PASS: Real Agent installed the empty environment successfully');
  const file = `/support-${run.runId}.txt`;
  const original = `Original test content ${run.runId}\n`;
  const changed = `Changed through delegated support ${run.runId}\n`;
  const ownerWorkspace = (operation, args) =>
    request('POST', `/services/${serviceId}/workspace/command`, owner, {
      operation,
      args,
    });
  if (!run.ticketId) {
    await ownerWorkspace('files.write', {
      path: file,
      expectedHash: '',
      contentBase64: Buffer.from(original).toString('base64'),
    });
    const ticket = await request('POST', '/support/tickets', owner, {
      serviceId,
      subject: `Agent verification ${run.runId.slice(0, 8)}`,
      body: 'Temporary automated verification without application secrets.',
    });
    run.ticketId = ticket.id;
    saveRun(run);
    await request('POST', `/support/tickets/${run.ticketId}/claim`, staff);
  }
  const base = `/support/tickets/${run.ticketId}`;
  const detail = () => request('GET', base, owner);
  const workspace = (grantId, operation, args) =>
    request('POST', `${base}/workspace`, staff, { grantId, operation, args });
  await request('POST', `${base}/access`, staff, {
    reason: 'Verify the temporary test file',
    scopes: ['files:read', 'files:write'],
    durationMinutes: 15,
  });
  const pending = (await detail()).grants.find(
    (grant) => grant.status === 'PENDING' && grant.staffId === run.staffId,
  );
  assert.ok(pending);
  await denied(
    () => workspace(pending.id, 'files.read', { path: file }),
    'Pending consent must not allow file access',
  );
  await request('POST', `${base}/access/${pending.id}`, owner, {
    decision: 'APPROVE',
  });
  const read = await workspace(pending.id, 'files.read', { path: file });
  assert.equal(Buffer.from(read.contentBase64, 'base64').toString(), original);
  await denied(
    () => workspace(pending.id, 'files.read', { path: '/.env' }),
    'Known secret paths require separate explicit consent',
  );
  await workspace(pending.id, 'files.write', {
    path: file,
    expectedHash: read.sha256,
    contentBase64: Buffer.from(changed).toString('base64'),
  });
  const observed = await ownerWorkspace('files.read', { path: file });
  assert.equal(
    Buffer.from(observed.contentBase64, 'base64').toString(),
    changed,
  );
  await request('POST', `${base}/access/${pending.id}`, owner, {
    decision: 'REVOKE',
  });
  await denied(
    () => workspace(pending.id, 'files.read', { path: file }),
    'Revocation must block further file reads',
  );
  console.log(
    'PASS: Real Agent read/write, owner verification, secret-path protection and immediate consent revocation',
  );

  await request('POST', `${base}/owner-access`, owner, {
    staffId: run.staffId,
    reason: 'Verify direct read-only owner consent',
    scopes: ['files:read'],
    durationMinutes: 15,
  });
  const direct = (await detail()).grants.find(
    (grant) => grant.status === 'ACTIVE',
  );
  assert.ok(direct);
  await workspace(direct.id, 'files.read', { path: file });
  await denied(
    () =>
      workspace(direct.id, 'files.write', {
        path: file,
        expectedHash: observed.sha256,
        contentBase64: Buffer.from('Forbidden write').toString('base64'),
      }),
    'Read-only consent must not permit writing',
  );
  // Only the owned test grant is expired; do not wait 15 minutes or alter any existing consent.
  await db.$executeRaw`UPDATE plugin_support_center.grants SET expires_at=clock_timestamp()-interval '1 second' WHERE id=${direct.id}::uuid AND ticket_id=${run.ticketId}::uuid AND staff_id=${run.staffId}`;
  await denied(
    () => workspace(direct.id, 'files.read', { path: file }),
    'Expired consent must block access',
  );
  const final = await ownerWorkspace('files.read', { path: file });
  assert.equal(Buffer.from(final.contentBase64, 'base64').toString(), changed);
  await request('POST', `${base}/status`, owner, { status: 'CLOSED' });
  const closed = await detail();
  assert.ok(closed.grants.every((grant) => grant.status === 'REVOKED'));
  run.stage = 'AGENT_TEST_PASSED';
  run.testFile = file;
  run.results = [
    'installation',
    'request-approval',
    'real-file-read',
    'real-file-write',
    'owner-verification',
    'secret-scope',
    'revocation',
    'direct-owner-consent',
    'read-only-scope',
    'expiry',
    'ticket-close',
  ];
  saveRun(run);
  console.log(
    'PASS: Direct owner consent, read-only scope, expiry and close-time revocation; ready for owned-resource cleanup',
  );
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
