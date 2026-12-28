const { test } = require('node:test');
const assert = require('node:assert/strict');
const { soakDuration, observeDeployment } = require('./soak-observer.cjs');
const { memoryBytes, fixtureSession } = require('./observe-setup-deployment.cjs');

const healthy = () => ({ healthy: true, build: { version: 'test', commit: 'a'.repeat(40) }, containers: ['backend', 'frontend', 'postgres', 'redis'].map(service => ({ service, running: true, restarts: 0, memoryBytes: 123 })) });
function clock() { let time = 0; return { now: () => time, pause: async ms => { time += ms; } }; }

test('requires a bounded explicit duration and defaults to no soak run', () => {
  assert.equal(soakDuration(undefined), 0);
  assert.equal(soakDuration('86400'), 86400);
  for (const value of ['0', '59', '172801', '1e5', '-1', '86400x']) assert.throws(() => soakDuration(value));
});
test('parses bounded memory units and refuses malformed readings', () => {
  assert.equal(memoryBytes('12.5MiB / 4GiB'), 13107200);
  assert.equal(memoryBytes('1GB / 4GB'), 1000000000);
  assert.throws(() => memoryBytes('unknown'));
});
test('renews an expired fixture JWT and retries only the authenticated read', async () => {
  const calls = [];
  const response = (status, cookies = []) => ({ status, ok: status < 400, headers: { getSetCookie: () => cookies }, arrayBuffer: async () => new ArrayBuffer(0) });
  const session = fixtureSession(async (route, options) => {
    calls.push({ route, ...options });
    if (route === '/api/auth/refresh') return response(201, ['access_token=new-test-value; HttpOnly']);
    return response(calls.length === 1 ? 401 : 200);
  }, { Cookie: 'access_token=old-test-value; refresh_token=fixture-refresh' });
  assert.equal((await session.read('/api/services')).status, 200);
  assert.deepEqual(calls.map(call => call.route), ['/api/services', '/api/auth/refresh', '/api/services']);
  assert.equal(calls[2].headers.Cookie, 'access_token=new-test-value; refresh_token=fixture-refresh');
});
test('failed fixture renewal cannot silently log in again or replay further reads', async () => {
  let calls = 0;
  const session = fixtureSession(async () => { calls++; return { status: 401, ok: false, arrayBuffer: async () => new ArrayBuffer(0) }; }, { Cookie: 'access_token=fixture; refresh_token=fixture' });
  await assert.rejects(session.read('/api/services'));
  assert.equal(calls, 2);
});
test('never reports completion before the entire monotonic interval has elapsed', async () => {
  const records = [];
  const report = await observeDeployment({ seconds: 120, sample: async () => healthy(), record: value => records.push(value), ...clock() });
  assert.equal(report.state, 'COMPLETED');
  assert.equal(report.elapsedSeconds, 120);
  assert.equal(report.samples, 3);
  assert.ok(records.slice(0, -1).every(value => value.state === 'RUNNING'));
});
test('operator cancellation is recorded separately and never passes acceptance', async () => {
  const records = [];
  await assert.rejects(observeDeployment({ seconds: 120, sample: async () => healthy(), record: value => records.push(value), shouldStop: () => true, ...clock() }));
  assert.equal(records.at(-1).state, 'CANCELLED');
  assert.equal(records.at(-1).samples, 0);
});
test('a recovered interruption remains a failed acceptance result and never leaks provider errors', async () => {
  let count = 0; const records = [];
  await assert.rejects(observeDeployment({ seconds: 120, sample: async () => { if (!count++) throw Error('password=fixture-secret'); return healthy(); }, record: value => records.push(value), ...clock() }));
  assert.equal(records.at(-1).state, 'FAILED');
  assert.equal(records.at(-1).failures, 1);
  assert.ok(!JSON.stringify(records).includes('fixture-secret'));
});
test('rejects restarted containers, identity drift and duplicate service observations', async t => {
  for (const change of [value => { value.containers[0].restarts = 1; }, value => { value.build.commit = 'b'.repeat(40); }, value => { value.containers[0].service = 'redis'; }]) {
    await t.test(String(change), async () => {
      let count = 0; const records = [];
      await assert.rejects(observeDeployment({ seconds: 180, sample: async () => { const value = healthy(); if (count++) change(value); return value; }, record: value => records.push(value), ...clock() }));
      assert.equal(records.at(-1).state, 'FAILED');
    });
  }
});
