const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { inspectConfiguration, applyInstallation, connections } = require('../deployment.cjs');
const native = require('../native-deployment.cjs');
const control = require('../../../../deployment/native/control.cjs');
const { stop, start } = require('../../../../deployment/native/launcher.cjs');
const { createGateway, headers } = require('../../../../deployment/native/gateway.cjs');
const { inheritedEnvironment } = require('../../../../deployment/native/environment.cjs');
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-deployment-test-'));
  t.after(() => { const resolved = fs.realpathSync(root); assert.ok(resolved.startsWith(fs.realpathSync(os.tmpdir()) + path.sep) && path.basename(resolved).startsWith('tyravex-deployment-test-')); fs.rmSync(resolved, { recursive: true, force: true }); });
  const source = path.join(root, 'source');
  for (const relative of ['apps/backend/src', 'apps/backend/node_modules', 'apps/backend/dist', 'apps/backend/storage', 'apps/frontend/src', 'packages/types/src', 'plugins', 'deployment/docker', 'scripts', '.git', 'local-data']) fs.mkdirSync(path.join(source, relative), { recursive: true });
  for (const [relative, content] of Object.entries({ 'package.json': '{"packageManager":"pnpm@10.32.1"}', 'pnpm-lock.yaml': 'lockfileVersion: 9', 'apps/backend/src/main.ts': 'actual-source', 'apps/backend/.env': 'SECRET=never-copy', 'apps/backend/node_modules/private.txt': 'never-copy', 'apps/backend/dist/main.js': 'never-copy', 'apps/backend/storage/private.txt': 'never-copy', 'local-data/private.txt': 'never-copy', '.git/config': 'never-copy', 'deployment/docker/backend.Dockerfile': 'FROM node:22' })) fs.writeFileSync(path.join(source, relative), content);
  for (const relative of ['apps/backend/src/modules/plugins/storage/reader.ts', 'apps/backend/src/modules/system-settings/backups/restore.ts', 'apps/frontend/src/features/services/backups/view.tsx', 'apps/backend/src/modules/build/service.ts']) { fs.mkdirSync(path.dirname(path.join(source, relative)), { recursive: true }); fs.writeFileSync(path.join(source, relative), 'real-source'); }
  return { root, source, directory: path.join(root, 'deployment') };
}
function configuration(f, overrides = {}) { return { target: 'native', mode: 'basic', directory: f.directory, publicUrl: 'http://127.0.0.1:18080', proxy: 'automatic', httpPort: 18080, backendPort: 18081, infrastructure: 'external',
  postgres: { host: '127.0.0.1', port: 5432, database: 'empty_installation', username: 'operator', password: 'private-db-password', tls: false }, redis: { host: '127.0.0.1', port: 6379, database: 0, username: '', password: 'private-redis-password', tls: false }, ...overrides }; }
function hooks(f, more = {}) { return { sourceRoot: f.source, allowMigrations: true, command: () => '10.32.1', packageManager: () => ({ file: process.execPath, prefix: [] }), probePort: async () => 'available',
  dockerReadiness: async () => ({ ready: true, blockers: [], warnings: [] }), testConnection: async (_config, kind) => ({ ok: true, code: kind === 'postgres' ? 'HOST_POSTGRES_OK' : 'HOST_REDIS_OK' }), ...more }; }
test('inspection is read-only and redacts passwords while native missing dependencies stay pending', async t => {
  const f = fixture(t), config = configuration(f);
  const report = await inspectConfiguration(config, hooks(f, { testConnection: async () => ({ ok: false, code: 'DEPENDENCIES_MISSING' }) }));
  assert.equal(report.ready, true); assert.equal(fs.existsSync(f.directory), false);
  assert.equal(report.checks.filter(check => check.code === 'DEPENDENCIES_MISSING' && check.status === 'warning').length, 2);
  assert.doesNotMatch(JSON.stringify(report), /private-db-password|private-redis-password/);
  assert.ok(report.actions.includes('INSTALL_FROZEN_DEPENDENCIES'));
});
test('managed Docker stays pending before containers exist and missing native auth/empty checks remain failures', async t => {
  const f = fixture(t);
  const config = configuration(f, { target: 'docker', infrastructure: 'managed' });
  const report = await inspectConfiguration(config, hooks(f, { testConnection: async () => { throw new Error('must not probe unavailable managed containers'); } }));
  assert.equal(report.ready, true); assert.ok(report.checks.some(c => c.code === 'MANAGED_CONNECTIONS_PENDING' && c.status === 'warning'));
  const failed = await inspectConfiguration(configuration(f), hooks(f, { testConnection: async () => ({ ok: false, code: 'HOST_POSTGRES_NOT_EMPTY' }) }));
  assert.equal(failed.ready, false);
});

test('a Node-only Docker host defers unavailable drivers to its image and refuses migrations when that check fails', async t => {
  const f = fixture(t), config = configuration(f, { target: 'docker' }), calls = [];
  const options = hooks(f, {
    testConnection: async () => ({ ok: false, code: 'DEPENDENCIES_MISSING' }),
    run: async (_file, args) => { calls.push(args); if (args.includes('../../deployment/native/check-connections.cjs')) throw new Error('RUNTIME_CONNECTION_CHECK_FAILED'); },
  });
  const report = await inspectConfiguration(config, options);
  assert.equal(report.ready, true);
  assert.equal(report.checks.filter(check => check.code === 'DEPENDENCIES_MISSING' && check.status === 'warning').length, 2);
  await assert.rejects(applyInstallation(config, options), /RUNTIME_CONNECTION_CHECK_FAILED/);
  assert.equal(calls.some(args => args.at(-1) === 'migrate'), false);
  assert.equal(calls.some(args => args.includes('up')), false);
});
test('apply requires explicit migration confirmation and rejects existing destinations without retry', async t => {
  const f = fixture(t);
  await assert.rejects(applyInstallation(configuration(f), { sourceRoot: f.source }), /EXPLICIT_MIGRATION/);
  assert.equal(fs.existsSync(f.directory), false);
  fs.mkdirSync(f.directory);
  await assert.rejects(applyInstallation(configuration(f), hooks(f)), /FRESH_DIRECTORY/);
});
test('native installs/builds only copied sources and rechecks copied runtime before migrate/start/health', async t => {
  const f = fixture(t), calls = [], phases = [], config = configuration(f, { dataDirectory: path.join(f.root, 'new-data') });
  const options = hooks(f, { testConnection: async () => ({ ok: false, code: 'DEPENDENCIES_MISSING' }), onPhase: phase => phases.push(phase), run: async (file, args, settings) => calls.push({ file, args, settings }), startRuntime: async directory => calls.push({ start: directory }), waitForHealth: async url => calls.push({ health: url }) });
  const result = await applyInstallation(config, options);
  assert.equal(result.target, 'native'); assert.equal(phases.at(-1), 'READY');
  const runtime = path.join(f.directory, 'runtime');
  assert.equal(fs.readFileSync(path.join(runtime, 'apps/backend/src/main.ts'), 'utf8'), 'actual-source');
  for (const relative of ['apps/backend/src/modules/plugins/storage/reader.ts', 'apps/backend/src/modules/system-settings/backups/restore.ts', 'apps/frontend/src/features/services/backups/view.tsx', 'apps/backend/src/modules/build/service.ts']) assert.equal(fs.readFileSync(path.join(runtime, relative), 'utf8'), 'real-source');
  for (const relative of ['apps/backend/.env', 'apps/backend/dist', 'apps/backend/storage', 'apps/backend/node_modules', 'local-data', '.git']) assert.equal(fs.existsSync(path.join(runtime, relative)), false);
  assert.ok(calls.find(c => c.args?.includes('--frozen-lockfile')));
  assert.ok(calls.filter(c => c.args).every(c => c.settings.cwd === runtime || c.settings.cwd === path.join(runtime, 'apps/backend')));
  const connection = calls.findIndex(c => c.args?.some(a => a.endsWith('/check-connections.cjs') || a.endsWith('\\check-connections.cjs')));
  const migration = calls.findIndex(c => c.args?.includes('deploy'));
  const startup = calls.findIndex(c => c.start);
  assert.ok(connection >= 0 && migration > connection && startup > migration);
  assert.ok(calls.at(-1).health); assert.equal(JSON.stringify(calls.filter(c => c.args).map(c => c.args)).includes('private-db-password'), false);
  assert.equal(fs.readFileSync(path.join(f.directory, 'environment.json'), 'utf8').includes('private-db-password'), true);
  const env = JSON.parse(fs.readFileSync(path.join(f.directory, 'environment.json')));
  assert.equal(env.HTTP_BIND_HOST, '127.0.0.1'); assert.equal(env.TRUSTED_PROXY_IPS, '127.0.0.1');
  assert.equal(Buffer.from(env.PANEL_BACKUP_KEY, 'base64').length, 32); assert.notEqual(env.PANEL_BACKUP_KEY, env.PANEL_SECURITY_KEY);
  assert.equal(env.TYRAVEX_DATA_DIRECTORY, config.dataDirectory);
});
test('failed copied-runtime connection check never reaches migrations or startup', async t => {
  const f = fixture(t), calls = [];
  await assert.rejects(applyInstallation(configuration(f), hooks(f, { run: async (_file, args) => { calls.push(args); if (args.some(arg => arg.endsWith('check-connections.cjs'))) throw new Error('RUNTIME_CONNECTION_CHECK_FAILED'); }, startRuntime: async () => { throw new Error('must not start'); } })), /RUNTIME_CONNECTION/);
  assert.equal(calls.some(args => args.includes('deploy')), false);
  assert.equal(fs.existsSync(f.directory), true);
});
test('source links fail without following private files', t => {
  const f = fixture(t); fs.symlinkSync(f.root, path.join(f.source, 'apps/backend/src/link'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => native.copySources(f.source, path.join(f.root, 'copy')), /SOURCE_LINK/);
});
test('Corepack present with an uncached manager is pending instead of triggering a download during inspection', async t => {
  const f = fixture(t);
  const result = await inspectConfiguration(configuration(f), hooks(f, { command: () => null, packageManager: () => ({ file: process.execPath, prefix: ['/installed/corepack.js', 'pnpm'] }) }));
  assert.equal(result.ready, true); assert.ok(result.checks.some(c => c.code === 'PNPM_DOWNLOAD_PENDING' && c.status === 'warning'));
});
test('native processes inherit only OS/tool settings and never ambient application listeners or credentials', () => {
  const result = inheritedEnvironment({ PATH: 'tools', SystemRoot: 'windows', HOME: 'operator-home', AGENT_TLS_PORT: '9443', HTTP_BIND_HOST: '0.0.0.0', TRUSTED_PROXY_IPS: '*', PGPASSWORD: 'private', DATABASE_URL: 'private', NODE_OPTIONS: '--require untrusted.js', CUSTOM_APP_SECRET: 'private' });
  assert.deepEqual(result, { PATH: 'tools', SystemRoot: 'windows', HOME: 'operator-home' });
});
test('Docker external form uses encoded selected connections, host mapping and safe data initialization before migrate', async t => {
  const f = fixture(t), calls = [], config = configuration(f, { target: 'docker', dataDirectory: path.join(f.root, 'new-docker-data') });
  const options = hooks(f, { run: async (file, args) => calls.push({ file, args }), waitForHealth: async url => calls.push({ health: url }) });
  await applyInstallation(config, options);
  const env = fs.readFileSync(path.join(f.directory, '.env'), 'utf8');
  assert.match(env, /host\.docker\.internal/); assert.doesNotMatch(env, /POSTGRES_PASSWORD=/);
  const custom = JSON.parse(fs.readFileSync(path.join(f.directory, 'compose.custom-data.yml')));
  assert.equal(custom.services['initialize-new-data'].network_mode, 'none');
  assert.deepEqual(custom.services['initialize-new-data'].volumes.map(v => v.target), ['/owned']);
  assert.equal(custom.services['initialize-new-data'].user, '0:0');
  assert.equal(custom.services['check-new-data'].user, '1000:1000');
  assert.equal(calls.some(c => c.args?.includes('initialize-new-data')), true);
  const check = calls.findIndex(c => c.args?.includes('../../deployment/native/check-connections.cjs'));
  const migration = calls.findIndex(c => c.args?.at(-1) === 'migrate');
  assert.ok(check >= 0 && migration > check); assert.ok(calls.at(-1).health);
});
test('native control authenticates identity before stop and never reads or kills a PID', async t => {
  const f = fixture(t); fs.mkdirSync(f.directory);
  const record = { version: 1, deploymentId: randomUUID(), instanceId: randomUUID(), token: 'a'.repeat(64), port: 23456, pid: process.pid };
  fs.writeFileSync(path.join(f.directory, 'native.json'), JSON.stringify({ version: 1, deploymentId: record.deploymentId }));
  fs.writeFileSync(control.file(f.directory), JSON.stringify(record), { mode: 0o600 });
  const methods = [];
  await assert.rejects(stop(f.directory, { request: async (_url, init) => { methods.push(init.method || 'GET'); return { ok: true, json: async () => ({ instanceId: record.instanceId, proof: 'wrong' }) }; } }), /NOT_AUTHENTICATED/);
  assert.deepEqual(methods, ['GET']); assert.equal(fs.existsSync(control.file(f.directory)), true);
  assert.equal(control.equal('é', 'a'), false);
});
test('unknown stale runtime status never spawns another process', async t => {
  const f = fixture(t); fs.mkdirSync(f.directory);
  const record = { version: 1, deploymentId: randomUUID(), instanceId: randomUUID(), token: 'a'.repeat(64), port: 23456 };
  fs.writeFileSync(path.join(f.directory, 'native.json'), JSON.stringify({ version: 1, deploymentId: record.deploymentId }));
  fs.writeFileSync(control.file(f.directory), JSON.stringify(record), { mode: 0o600 });
  let spawned = false;
  await assert.rejects(start(f.directory, { spawn: () => { spawned = true; }, request: async () => { throw new Error('unknown endpoint timeout'); } }), /unknown/);
  assert.equal(spawned, false); assert.equal(fs.existsSync(control.file(f.directory)), true);
});
test('gateway serves actual frontend files and forwards API path while replacing spoofed proxy headers', async t => {
  const f = fixture(t), frontend = path.join(f.root, 'frontend'); fs.mkdirSync(frontend); fs.writeFileSync(path.join(frontend, 'index.html'), '<html>actual frontend</html>');
  let forwarded;
  const backend = http.createServer((request, response) => { forwarded = { url: request.url, proto: request.headers['x-forwarded-proto'], for: request.headers['x-forwarded-for'] }; response.setHeader('content-type', 'application/json'); response.end('{"required":true}'); });
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  const gateway = createGateway({ frontendDirectory: frontend, backendPort: backend.address().port, publicUrl: 'https://panel.example.com' });
  await new Promise(resolve => gateway.listen(0, '127.0.0.1', resolve));
  t.after(() => { gateway.closeAllConnections(); gateway.close(); backend.closeAllConnections(); backend.close(); });
  const origin = `http://127.0.0.1:${gateway.address().port}`;
  assert.match(await (await fetch(origin + '/admin')).text(), /actual frontend/);
  assert.equal((await fetch(origin + '/api/setup/status', { headers: { 'X-Forwarded-Proto': 'fake', 'X-Forwarded-For': 'fake' } })).status, 200);
  assert.equal(forwarded.url, '/setup/status'); assert.equal(forwarded.proto, 'https'); assert.equal(forwarded.for, '127.0.0.1');
  assert.equal((await fetch(origin + '/.env')).status, 400);
});
