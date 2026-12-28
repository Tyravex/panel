// Explicit opt-in integration test. Every container and volume belongs to a
// unique Compose project and uses new, generated credentials only.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { plan, prepare } = require('../install.cjs');
const { dockerEnvironment } = require('../docker-environment.cjs');

async function main() {
  if (process.env.TYRAVEX_TEST_SETUP_ACTIVE !== '1') throw new Error('Explicit isolated setup test opt-in is required');
  const soakSeconds = require('./soak-observer.cjs').soakDuration(process.env.TYRAVEX_TEST_SETUP_SOAK_SECONDS);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-setup-smoke-'));
  const directory = path.join(root, 'deployment');
  const project = `tyravex-setup-test-${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const port = await new Promise((resolve, reject) => {
    const server = net.createServer(); server.on('error', reject);
    server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => resolve(address.port)); });
  });
  const options = { '--directory': directory, '--url': `http://127.0.0.1:${port}`,
    '--backend-image': 'tyravex-setup-backend-test:20261211', '--frontend-image': 'tyravex-setup-frontend-test:20261211' };
  const proposal = plan(options);
  prepare(options, proposal);
  const compose = args => {
    const result = spawnSync('docker', ['compose', '-p', project, ...args], { cwd: directory, encoding: 'utf8', env: dockerEnvironment(), windowsHide: true });
    if (result.status !== 0) {
      const logs = spawnSync('docker', ['compose', '-p', project, 'logs', '--no-color', '--tail', '45', 'backend', 'migrate'], { cwd: directory, encoding: 'utf8' });
      fs.writeFileSync(path.resolve(__dirname, '../../../local-data/setup-smoke-diagnostics.log'),
        [result.stderr, logs.stdout, logs.stderr].filter(Boolean).join('\n').replace(/[a-f0-9]{64}/g, '[redacted]'));
      throw new Error(`Owned Compose ${args.join(' ')} failed`);
    }
    return result.stdout;
  };
  const get = (route, init = {}) => fetch(`${proposal.url}${route}`, { ...init, signal: AbortSignal.timeout(65000) });
  try {
    console.log('Starting isolated setup stack on loopback. No existing deployment configuration is loaded.');
    compose(['up', '-d', '--wait', 'postgres', 'redis']);
    compose(['run', '--rm', '--no-deps', 'migrate', 'node', '../../deployment/docker/check-fresh-database.cjs']);
    compose(['up', '-d', '--wait', '--wait-timeout', '45']);
    const html = await get('/setup'); assert.equal(html.status, 200); assert.match(await html.text(), /<html/);
    const status = await get('/api/setup/status'); assert.equal(status.status, 200);
    assert.equal((await status.json()).required, true);
    assert.equal((await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 404);
    assert.equal((await get('/api/setup/checks')).status, 401);
    const token = fs.readFileSync(path.join(directory, 'setup-token'), 'utf8').trim();
    const startupLogs = compose(['logs', '--no-color', 'backend']);
    assert.ok(startupLogs.includes(`Installation code: ${token}`), 'Fresh setup must log the same code as its protected file');
    const headers = { 'Content-Type': 'application/json', 'X-Tyravex-Setup-Token': token };
    const checks = await get('/api/setup/checks', { headers });
    assert.equal(checks.status, 200);
    const readiness = await checks.json();
    assert.equal(readiness.ready, true);
    assert.equal(readiness.report.format, 'tyravex.setup-readiness.v1');
    assert.equal(readiness.deployment.installationMode, 'basic');
    assert.ok(!JSON.stringify(readiness.report).includes(token));
    const input = { owner: { username: 'test-owner', email: 'owner@example.test', password: 'temporary-test-password-only' },
      panelName: 'Temporary setup test', language: 'pl', timeZone: 'Europe/Warsaw', defaultRole: 'User', registrationEnabled: false };
    const saved = await get('/api/setup/complete', { method: 'POST', headers, body: JSON.stringify(input) });
    assert.equal(saved.status, 201); assert.equal((await saved.json()).completed, true);
    let active = false;
    for (let i = 0; i < 50; i++) {
      try { const response = await get('/api/setup/status'); const value = await response.json(); active = response.ok && value.ready && !value.required; }
      catch { /* The same process briefly closes its setup listener before starting the normal app. */ }
      if (active) break;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    assert.equal(active, true, 'Normal panel failed to start after setup');
    const login = await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usernameOrEmail: 'test-owner', password: input.owner.password }) });
    assert.equal(login.status, 201);
    const cookies = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const me = await get('/api/auth/me', { headers: { Cookie: cookies } });
    assert.equal(me.status, 200); assert.ok((await me.json()).roles.includes('Owner'));
    const ownerHeaders = { Cookie: cookies, 'Content-Type': 'application/json' };
    assert.equal((await get('/api/admin/setup/onboarding')).status, 401);
    const onboarding = await get('/api/admin/setup/onboarding', { headers: ownerHeaders });
    assert.equal(onboarding.status, 200);
    const initial = await onboarding.json();
    assert.deepEqual(initial.preferences, { plugins: [], eggs: [], smtp: false, mfa: false, officialAddons: false });
    assert.equal(initial.completed, false);
    const smtp = await get('/api/admin/setup/security/smtp-credential', { headers: ownerHeaders });
    assert.equal(smtp.status, 200); assert.equal((await smtp.json()).configured, false);
    const catalog = await get('/api/admin/setup/onboarding/catalog', { headers: ownerHeaders });
    assert.equal(catalog.status, 200);
    const candidate = (await catalog.json()).plugins.find(item => item.id === 'tyravex.user-last-seen');
    assert.ok(candidate && candidate.state === 'AVAILABLE');
    const selection = { kind: 'plugin', id: candidate.id, version: candidate.version, sha256: candidate.sha256, requestId: randomUUID() };
    const installed = await get('/api/admin/setup/onboarding/item', { method: 'POST', headers: ownerHeaders, body: JSON.stringify(selection) });
    assert.equal(installed.status, 201);
    const receipt = await installed.json(); assert.equal(receipt.status, 'SUCCEEDED');
    const replay = await get('/api/admin/setup/onboarding/item', { method: 'POST', headers: ownerHeaders, body: JSON.stringify(selection) });
    assert.deepEqual(await replay.json(), receipt);
    const security = await get('/api/admin/configuration/security', { headers: ownerHeaders });
    assert.equal(security.status, 200);
    const securityBefore = await security.json(); assert.equal(securityBefore.value.mfaEnabled, false);
    const enrollment = await get('/api/admin/setup/security/mfa-enrollment', { method: 'POST', headers: ownerHeaders, body: JSON.stringify({ confirmationPassword: input.owner.password, expectedVersion: securityBefore.version }) });
    assert.equal(enrollment.status, 201);
    const enrolledPolicy = (await enrollment.json()).value;
    assert.equal(enrolledPolicy.mfaEnabled, true);
    assert.equal(enrolledPolicy.requireAdminMfa, securityBefore.value.requireAdminMfa);
    const finished = await get('/api/admin/setup/onboarding/complete', { method: 'POST', headers: ownerHeaders, body: '{}' });
    assert.equal(finished.status, 201); assert.equal((await finished.json()).completed, true);
    assert.equal((await get('/api/setup/complete', { method: 'POST', headers, body: JSON.stringify(input) })).status, 404);
    const registration = await get('/api/auth/registration-settings');
    assert.equal((await registration.json()).enabled, false);
    const nonempty = spawnSync('docker', ['compose', '-p', project, 'run', '--rm', '--no-deps', 'migrate', 'node', '../../deployment/docker/check-fresh-database.cjs'], { cwd: directory, encoding: 'utf8', env: dockerEnvironment(), windowsHide: true });
    assert.notEqual(nonempty.status, 0, 'First installation must refuse a database that already contains panel data');
    compose(['restart', 'backend']);
    let restored = false;
    for (let i = 0; i < 50; i++) {
      try { const response = await get('/api/auth/me', { headers: { Cookie: cookies } }); restored = response.ok && (await response.json()).roles.includes('Owner'); }
      catch { /* Wait for only the owned backend to restart. */ }
      if (restored) break;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    assert.equal(restored, true, 'Owner/session must survive a backend restart');
    const persisted = await get('/api/setup/status');
    assert.equal((await persisted.json()).required, false);
    const restartLogs = compose(['logs', '--no-color', 'backend']);
    assert.equal(restartLogs.split('Installation code: ').length - 1, 1, 'Completed setup must not log its code again after restart');
    const persistedOnboarding = await get('/api/admin/setup/onboarding', { headers: ownerHeaders });
    const state = await persistedOnboarding.json();
    assert.equal(state.completed, true); assert.equal(state.items[0].status, 'SUCCEEDED');
    await require('./restore-smoke.cjs').restoreSmoke({ root, directory, compose, url: proposal.url });
    console.log('PASS: real images, migrations, readiness report, Owner login, optional onboarding, native installation/no replay, explicit MFA enrollment, persistent restart and permanently closed setup');
    if (soakSeconds) await require('./observe-setup-deployment.cjs').observeSetupDeployment({ root, project, compose, get, ownerHeaders, seconds: soakSeconds });
  } finally {
    if (!/^tyravex-setup-test-[a-f0-9]{12}$/.test(project) || !path.basename(root).startsWith('tyravex-setup-smoke-')) throw new Error('Unsafe test cleanup');
    compose(['down', '--volumes', '--remove-orphans']);
    fs.rmSync(root, { recursive: true, force: true });
    console.log('Removed only the owned setup test containers, volumes and configuration.');
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Isolated setup smoke test failed'); process.exitCode = 1; });
