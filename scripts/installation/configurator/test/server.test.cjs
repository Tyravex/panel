const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createSession } = require('../session.cjs');
const { createHostSetupServer } = require('../server.cjs');

async function fixture(t, overrides = {}) {
  const session = createSession();
  let calls = 0;
  const configuration = { target: 'native', mode: 'advanced', directory: path.join(session.directory, 'deployment'), publicUrl: 'http://localhost:18080', infrastructure: 'external', postgres: { host: 'localhost', port: 5432, database: 'new_panel', username: 'operator', password: 'private-test-db-password', tls: false }, redis: { host: 'localhost', port: 6379, password: 'private-test-redis-password', tls: false } };
  const server = createHostSetupServer({ session, adapters: {
    validateConfiguration: input => input,
    inspectConfiguration: async input => ({ summary: { ...input, secret: 'private-never-returned' }, ready: true, checks: [{ key: 'runtime', status: 'passed', code: 'NODE_READY' }], actions: ['CREATE_DEPLOYMENT'] }),
    testConnection: async () => ({ ok: false, code: 'CONNECTION_FAILED' }),
    applyInstallation: async (input, options) => { calls++; assert.equal(input.postgres.password, configuration.postgres.password); assert.equal(options.allowMigrations, true); options.onPhase('READY'); },
    ...overrides,
  } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (route, input, headers = {}) => fetch(`${origin}${route}`, { method: input === undefined ? 'GET' : 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Tyravex-Installer-Token': session.token, ...headers }, ...(input === undefined ? {} : { body: JSON.stringify(input) }) });
  const check = () => request('/api/host-setup/check', { configuration }).then(response => response.json());
  const state = () => request('/api/host-setup/status').then(response => response.json());
  const wait = async () => {
    for (let count = 0; count < 100; count++) { const value = await state(); if (value.job?.state !== 'RUNNING') return value.job; await new Promise(resolve => setTimeout(resolve, 10)); }
    throw new Error('Test job did not finish');
  };
  t.after(async () => { server.closeIdleConnections(); await new Promise(resolve => server.close(resolve)); session.dispose(); });
  return { session, server, origin, configuration, request, check, state, wait, calls: () => calls };
}
test('host installer is loopback-only, authenticated, no-store and not reachable through foreign Origin or Host', async t => {
  const f = await fixture(t);
  assert.equal(f.server.address().address, '127.0.0.1');
  assert.equal((await f.request('/api/host-setup/meta', undefined, { 'X-Tyravex-Installer-Token': '' })).status, 401);
  assert.equal((await f.request('/api/host-setup/check', { configuration: f.configuration }, { Origin: 'https://other.example' })).status, 403);
  const foreignHost = await new Promise((accept, reject) => {
    http.get(`${f.origin}/api/host-setup/status`, { headers: { Host: 'untrusted.example', 'X-Tyravex-Installer-Token': f.session.token, Connection: 'close' } }, response => { response.resume(); accept(response.statusCode); }).on('error', reject);
  });
  assert.equal(foreignHost, 403);
  const meta = await f.request('/api/host-setup/meta');
  assert.equal(meta.status, 200); assert.equal(meta.headers.get('cache-control'), 'no-store');
  assert.equal((await meta.json()).defaultBackendPort, 3001);
  assert.equal((await f.request(`/api/host-setup/status?token=${f.session.token}`)).status, 400);
});
test('plan and job receipts exclude secrets; repeated apply never repeats installation', async t => {
  const f = await fixture(t);
  const plan = await f.check();
  assert.equal(plan.ready, true); assert.ok(!JSON.stringify(plan).includes('private-'));
  assert.equal(plan.summary.postgres.username, 'operator');
  const input = { planId: plan.planId, confirmation: true, allowMigrations: true };
  assert.equal((await f.request('/api/host-setup/apply', { ...input, configuration: {} })).status, 400);
  assert.equal((await f.request('/api/host-setup/apply', input)).status, 202);
  assert.equal((await f.wait()).state, 'SUCCEEDED');
  assert.equal((await f.request('/api/host-setup/apply', input)).status, 202);
  assert.equal(f.calls(), 1);
  const job = (await f.state()).job;
  const receipt = fs.readFileSync(path.join(f.session.directory, `job-${job.jobId}.json`), 'utf8');
  assert.ok(!receipt.includes('private-')); assert.equal(job.url, f.configuration.publicUrl);
});

test('host setup serves the canonical layout stylesheet imported by the React setup', async t => {
  const f = await fixture(t);
  const response = await f.request('/setup-layout.css', undefined, { 'X-Tyravex-Installer-Token': '' });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/css/);
  const file = path.resolve(__dirname, '../../../../apps/frontend/src/features/setup/ui/layout/setup-layout.css');
  assert.equal(await response.text(), fs.readFileSync(file, 'utf8'));
  const html = await (await f.request('/host-setup')).text();
  assert.match(html, /href="\/setup-layout.css"/);
  assert.match(html, /tyravex-setup setup-shell/);
  assert.match(html, /class="setup-container"/);
  const translations = await (await f.request('/assets/i18n/pl.json', undefined, { 'X-Tyravex-Installer-Token': '' })).json();
  const common = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../apps/frontend/src/shared/i18n/locales/pl/common.json'), 'utf8'));
  assert.equal(translations.common.copyright, common.common.copyright);
  assert.ok(!html.includes('Powered by Tyravex'));
});
test('configuration and migrations require explicit confirmations and a current successful plan', async t => {
  const f = await fixture(t);
  const plan = await f.check();
  assert.equal((await f.request('/api/host-setup/apply', { planId: plan.planId, confirmation: true, allowMigrations: false })).status, 400);
  await f.request('/api/host-setup/test-connection', { configuration: f.configuration, kind: 'postgres' });
  assert.equal((await f.request('/api/host-setup/apply', { planId: plan.planId, confirmation: true, allowMigrations: true })).status, 409);
  assert.equal(f.calls(), 0);
});
test('failure during migrations remains unknown and cannot authorize automatic replay', async t => {
  let mutations = 0;
  const f = await fixture(t, { applyInstallation: async (_input, options) => { mutations++; options.onPhase('MIGRATING'); throw new Error('raw-private-db-password'); } });
  const plan = await f.check(), input = { planId: plan.planId, confirmation: true, allowMigrations: true };
  await f.request('/api/host-setup/apply', input);
  const job = await f.wait(); assert.equal(job.state, 'UNKNOWN'); assert.equal(job.code, 'INSTALLATION_FAILED');
  assert.ok(!JSON.stringify(job).includes('private-'));
  await f.request('/api/host-setup/apply', input); assert.equal(mutations, 1);
});
test('missing file-state persistence stops installation before any mutation', async t => {
  const f = await fixture(t);
  const plan = await f.check();
  const write = fs.writeFileSync;
  fs.writeFileSync = (...args) => { if (String(args[0]).includes('job-')) throw new Error('test disk failure'); return write(...args); };
  try {
    const response = await f.request('/api/host-setup/apply', { planId: plan.planId, confirmation: true, allowMigrations: true });
    assert.equal(response.status, 503); assert.equal(f.calls(), 0);
  } finally { fs.writeFileSync = write; }
});
test('installer does not serve arbitrary files, accept oversized bodies or return stack traces', async t => {
  const f = await fixture(t);
  assert.equal((await f.request('/server.cjs')).status, 404);
  assert.equal((await f.request('/.env')).status, 404);
  const response = await f.request('/api/host-setup/check', { configuration: 'x'.repeat(70000) });
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { code: 'REQUEST_TOO_LARGE' });
});
test('expired installer sessions refuse authorization', () => {
  const session = createSession({ lifetimeMs: -1 });
  try { assert.equal(session.authorize(session.token), 401); }
  finally { session.dispose(); }
});
