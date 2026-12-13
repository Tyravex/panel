// Explicit opt-in integration. All infrastructure and runtime data belong to this test.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { createRequire } = require('node:module');
const { createSession } = require('../session.cjs');
const { createHostSetupServer } = require('../server.cjs');
const { testConnection } = require('../connections.cjs');
const { safeEnvironment } = require('../deployment.cjs');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer(); server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)); });
  });
}
async function eventually(operation, milliseconds = 60000) {
  const until = Date.now() + milliseconds;
  while (Date.now() < until) { try { const result = await operation(); if (result) return result; } catch {} await sleep(250); }
  throw new Error('ISOLATED_TEST_DEADLINE');
}
async function main() {
  if (process.env.TYRAVEX_TEST_HOST_ACTIVE !== '1') throw new Error('Explicit isolated host test opt-in is required');
  const source = path.resolve(__dirname, '../../../..');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-host-smoke-'));
  const id = randomBytes(6).toString('hex');
  const names = [`tyravex-host-test-${id}-pg`, `tyravex-host-test-${id}-redis`];
  const password = randomBytes(24).toString('hex');
  const diagnostic = path.join(source, 'local-data/host-native-smoke-diagnostics.log');
  const deployment = path.join(root, 'deployment');
  let server, session, started = false, client;
  const docker = args => {
    const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true,
      env: { ...safeEnvironment(), ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^DOCKER_/i.test(key))) } });
    if (result.status !== 0) throw new Error('ISOLATED_DOCKER_COMMAND_FAILED');
    return result.stdout.trim();
  };
  const redact = text => String(text).replaceAll(password, '[test-secret]').replace(/[a-f0-9]{64}/g, '[redacted]');
  try {
    console.log('Starting owned PostgreSQL/Redis on random loopback ports.');
    docker(['run', '-d', '--name', names[0], '-p', '127.0.0.1::5432', '-e', 'POSTGRES_USER=host_test', '-e', 'POSTGRES_DB=host_test', '-e', `POSTGRES_PASSWORD=${password}`, '--tmpfs', '/var/lib/postgresql/data', 'postgres:15-alpine']);
    docker(['run', '-d', '--name', names[1], '-p', '127.0.0.1::6379', 'redis:7-alpine', 'redis-server', '--save', '', '--appendonly', 'no', '--requirepass', password]);
    const portOf = name => Number(JSON.parse(docker(['inspect', name]))[0].NetworkSettings.Ports[name.endsWith('-pg') ? '5432/tcp' : '6379/tcp'][0].HostPort);
    const httpPort = await freePort(), backendPort = await freePort();
    assert.notEqual(httpPort, backendPort);
    const configuration = { target: 'native', mode: 'advanced', infrastructure: 'external', proxy: 'automatic',
      directory: deployment, dataDirectory: path.join(root, 'data'), publicUrl: `http://127.0.0.1:${httpPort}`, httpPort, backendPort,
      postgres: { host: '127.0.0.1', port: portOf(names[0]), database: 'host_test', username: 'host_test', password, tls: false },
      redis: { host: '127.0.0.1', port: portOf(names[1]), database: 0, username: '', password, tls: false } };
    await eventually(async () => (await testConnection(configuration, 'postgres')).ok && (await testConnection(configuration, 'redis')).ok);
    assert.equal((await testConnection({ ...configuration, postgres: { ...configuration.postgres, password: 'wrong-test-password' } }, 'postgres')).code, 'HOST_POSTGRES_AUTH_FAILED');
    assert.equal((await testConnection({ ...configuration, redis: { ...configuration.redis, password: 'wrong-test-password' } }, 'redis')).code, 'HOST_REDIS_AUTH_FAILED');
    const backendRequire = createRequire(path.join(source, 'apps/backend/package.json'));
    const { Client } = backendRequire('pg');
    client = new Client({ host: configuration.postgres.host, port: configuration.postgres.port, user: 'host_test', database: 'host_test', password });
    await client.connect();
    await client.query('CREATE TABLE host_test_guard(id integer)');
    assert.equal((await testConnection(configuration, 'postgres')).code, 'HOST_POSTGRES_DATABASE_NOT_EMPTY');
    await client.query('DROP TABLE host_test_guard');
    assert.equal((await testConnection(configuration, 'postgres')).ok, true);
    console.log('PASS: real read-only connection checks, rejected credentials and nonempty database.');
    session = createSession();
    server = createHostSetupServer({ session, sourceRoot: source });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const token = fs.readFileSync(session.file, 'utf8').trim();
    const request = (route, input) => fetch(`${origin}/api/host-setup/${route}`, { method: input ? 'POST' : 'GET',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Tyravex-Installer-Token': token },
      ...(input ? { body: JSON.stringify(input) } : {}), signal: AbortSignal.timeout(60000) });
    const planResponse = await request('check', { configuration });
    assert.equal(planResponse.status, 200);
    const plan = await planResponse.json();
    assert.equal(plan.ready, true, JSON.stringify(plan.checks));
    assert.ok(!JSON.stringify(plan).includes(password));
    const applyResponse = await request('apply', { planId: plan.planId, confirmation: true, allowMigrations: true });
    assert.equal(applyResponse.status, 202); started = true;
    let lastPhase;
    const final = await eventually(async () => {
      const { job } = await (await request('status')).json();
      if (job?.phase !== lastPhase) { lastPhase = job?.phase; console.log(`Native installer phase: ${lastPhase}`); }
      assert.ok(!JSON.stringify(job).includes(password));
      return job && job.state !== 'RUNNING' ? job : false;
    }, 20 * 60000);
    assert.equal(final.state, 'SUCCEEDED', JSON.stringify(final));
    const url = configuration.publicUrl;
    const get = (route, init = {}) => fetch(`${url}${route}`, { ...init, signal: AbortSignal.timeout(60000) });
    assert.equal((await get('/setup')).status, 200);
    assert.equal((await (await get('/api/setup/status')).json()).required, true);
    const setupToken = fs.readFileSync(path.join(deployment, 'setup-token'), 'utf8').trim();
    const setupHeaders = { 'Content-Type': 'application/json', 'X-Tyravex-Setup-Token': setupToken };
    const readiness = await get('/api/setup/checks', { headers: setupHeaders });
    assert.equal(readiness.status, 200); assert.equal((await readiness.json()).ready, true);
    const input = { owner: { username: 'native-test-owner', email: 'native-owner@example.test', password: 'isolated-owner-password-only' },
      panelName: 'Isolated native test', language: 'pl', timeZone: 'Europe/Warsaw', defaultRole: 'User', registrationEnabled: false };
    const completed = await get('/api/setup/complete', { method: 'POST', headers: setupHeaders, body: JSON.stringify(input) });
    assert.equal(completed.status, 201);
    await eventually(async () => { const response = await get('/api/setup/status'); const state = await response.json(); return response.ok && state.ready && !state.required; });
    const login = await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usernameOrEmail: input.owner.username, password: input.owner.password }) });
    assert.equal(login.status, 201);
    const cookies = login.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
    const me = await get('/api/auth/me', { headers: { Cookie: cookies } });
    assert.equal(me.status, 200); assert.ok((await me.json()).roles.includes('Owner'));
    assert.equal((await get('/api/setup/complete', { method: 'POST', headers: setupHeaders, body: JSON.stringify(input) })).status, 404);
    assert.equal((await testConnection(configuration, 'postgres')).code, 'HOST_POSTGRES_DATABASE_NOT_EMPTY');
    const env = JSON.parse(fs.readFileSync(path.join(deployment, 'environment.json'), 'utf8'));
    assert.equal(env.HTTP_BIND_HOST, '127.0.0.1'); assert.equal(env.TRUSTED_PROXY_IPS, '127.0.0.1');
    const runtimeLog = fs.readFileSync(path.join(deployment, 'logs/runtime.log'), 'utf8');
    assert.ok(runtimeLog.includes(`Installation code: ${setupToken}`));
    console.log('PASS: real isolated native build, migrations, browser plan/apply, private runtime, Owner login and closed setup.');
  } catch (error) {
    const paths = ['logs/installation.log', 'logs/runtime.log'].map(file => path.join(deployment, file));
    const logs = paths.filter(file => fs.existsSync(file)).map(file => redact(fs.readFileSync(file, 'utf8')));
    fs.writeFileSync(diagnostic, logs.join('\n'), { mode: 0o600 });
    throw error;
  } finally {
    await client?.end().catch(() => undefined);
    let stopped = true;
    if (started && fs.existsSync(path.join(deployment, '.native-control.json'))) {
      try { await require(path.join(deployment, 'runtime/deployment/native/launcher.cjs')).stop(deployment); }
      catch { stopped = false; console.error('Owned native runtime stop not confirmed; temporary files preserved.'); }
    }
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    session?.dispose();
    for (const name of names) {
      assert.match(name, /^tyravex-host-test-[a-f0-9]{12}-(pg|redis)$/);
      spawnSync('docker', ['rm', '-f', '-v', name], { stdio: 'ignore', windowsHide: true });
    }
    if (stopped) {
      const resolved = fs.realpathSync(root);
      assert.equal(path.dirname(resolved), fs.realpathSync(os.tmpdir())); assert.match(path.basename(resolved), /^tyravex-host-smoke-/);
      fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 });
    }
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
