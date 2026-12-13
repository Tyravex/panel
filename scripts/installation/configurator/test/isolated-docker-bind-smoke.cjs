const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
if (process.env.TYRAVEX_TEST_HOST_BIND_ACTIVE !== '1') throw new Error('Explicit isolated Docker bind test opt-in is required');
const source = path.resolve(__dirname, '../../../..');
const { copySources } = require('../native-deployment.cjs');
const { applyInstallation, run, safeEnvironment } = require('../deployment.cjs');
const { dockerEnvironment } = require('../../docker-environment.cjs');
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const project = `tyravex-host-bind-test-20261212-${suffix}`;
const backendImage = `tyravex-host-bind-backend-test:20261212-${suffix}`;
const frontendImage = `tyravex-host-bind-frontend-test:20261212-${suffix}`;
const evidence = path.join(source, 'local-data/host-bind-smoke-20261212-result.json');
fs.mkdirSync(path.dirname(evidence), { recursive: true, mode: 0o700 });
let temporary, deployment, prepared = false;
const phases = [];
const checks = {};
function docker(args, { quiet = false } = {}) {
  const result = spawnSync('docker', args, { cwd: deployment || source, env: dockerEnvironment(), encoding: 'utf8', windowsHide: true, timeout: 180000, maxBuffer: 8 * 1024 ** 2 });
  if (!quiet && result.status !== 0) throw new Error('ISOLATED_DOCKER_OPERATION_FAILED');
  return result;
}
async function main() {
  temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-host-bind-test-20261212-')));
  deployment = path.join(temporary, 'deployment');
  const stagedSource = path.join(temporary, 'source');
  copySources(source, stagedSource);
  const port = await new Promise((resolve, reject) => { const server = net.createServer(); server.on('error', reject); server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)); }); });
  const config = { target: 'docker', mode: 'basic', directory: deployment, dataDirectory: path.join(temporary, 'new-data'), publicUrl: `http://127.0.0.1:${port}`, proxy: 'automatic', httpPort: port, backendPort: 3000, infrastructure: 'managed' };
  const adapterRun = async (file, args, settings) => {
    if (!prepared) {
      const envFile = path.join(deployment, '.env');
      let text = fs.readFileSync(envFile, 'utf8');
      for (const [key, value] of Object.entries({ COMPOSE_PROJECT_NAME: project, TYRAVEX_BACKEND_IMAGE: backendImage, TYRAVEX_FRONTEND_IMAGE: frontendImage })) text = text.replace(new RegExp(`^${key}='[^']*'`, 'm'), `${key}='${value}'`);
      fs.writeFileSync(envFile, text, { mode: 0o600 }); prepared = true;
    }
    console.log(`PHASE_COMMAND ${args.slice(0, 4).join(' ')}`);
    await run(file, args, settings);
  };
  await applyInstallation(config, { allowMigrations: true, sourceRoot: stagedSource, run: adapterRun,
    onPhase: phase => { phases.push(phase); console.log(`PHASE ${phase}`); } });
  checks.ready = phases.at(-1) === 'READY';
  const origin = config.publicUrl;
  const token = fs.readFileSync(path.join(deployment, 'setup-token'), 'utf8').trim();
  const headers = { 'Content-Type': 'application/json', 'X-Tyravex-Setup-Token': token };
  const get = (route, init = {}) => fetch(origin + route, { ...init, signal: AbortSignal.timeout(10000) });
  const status = await get('/api/setup/status'); assert.equal(status.status, 200); assert.equal((await status.json()).required, true);
  const readiness = await get('/api/setup/checks', { headers }); assert.equal(readiness.status, 200); assert.equal((await readiness.json()).ready, true); checks.setupReady = true;
  const writeCheck = docker(['compose', 'run', '--rm', '--no-deps', '--user', '1000:1000', 'backend', 'node', '-e', "const fs=require('fs');const p='/app/apps/backend/storage/.bind-smoke-probe';fs.writeFileSync(p,'owned-test',{flag:'wx',mode:0o600});fs.unlinkSync(p);console.log(JSON.stringify({uid:process.getuid(),owner:fs.statSync('/app/apps/backend/storage').uid,writable:true}));"]);
  const resultLine = writeCheck.stdout.trim().split(/\r?\n/).findLast(line => line.startsWith('{'));
  const permissions = JSON.parse(resultLine); assert.equal(permissions.uid, 1000); assert.equal(permissions.writable, true); checks.bindPermissions = permissions;
  const input = { owner: { username: 'bind-smoke-owner', email: 'bind-owner@example.test', password: 'Temporary-bind-test-only-password' }, panelName: 'Isolated bind test', language: 'pl', timeZone: 'Europe/Warsaw', defaultRole: 'User', registrationEnabled: false };
  const saved = await get('/api/setup/complete', { method: 'POST', headers, body: JSON.stringify(input) }); assert.equal(saved.status, 201); assert.equal((await saved.json()).completed, true);
  let active = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { const response = await get('/api/setup/status'); const value = await response.json(); active = response.ok && value.ready && !value.required; if (active) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.ok(active, 'Own normal panel must start after setup transition');
  const login = await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usernameOrEmail: input.owner.username, password: input.owner.password }) });
  assert.equal(login.status, 201, 'Own new Owner must be able to log in after setup transition');
  const cookies = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  const me = await get('/api/auth/me', { headers: { Cookie: cookies } }); assert.equal(me.status, 200); assert.ok((await me.json()).roles.includes('Owner')); checks.ownerLogin = true;
  const volumes = JSON.parse(docker(['compose', 'config', '--format', 'json']).stdout);
  assert.equal(volumes.services.backend.ports, undefined); assert.equal(volumes.services.frontend.ports[0].host_ip, '127.0.0.1'); checks.backendUnpublished = true;
  console.log('PASS isolated custom-data managed Docker install, UID1000 write, setup and Owner login');
}
async function cleanup() {
  if (prepared) {
    if (!/^tyravex-host-bind-test-20261212-[a-f0-9]{12}$/.test(project)) throw new Error('WRONG_TEST_PROJECT');
    const listed = docker(['compose', '-p', project, 'ps', '-aq'], { quiet: true });
    const ids = listed.stdout.trim().split(/\r?\n/).filter(Boolean);
    for (const id of ids) {
      const inspected = JSON.parse(docker(['inspect', id]).stdout)[0];
      if (inspected.Config.Labels['com.docker.compose.project'] !== project) throw new Error('FOREIGN_CONTAINER_REFUSED');
    }
    const down = docker(['compose', '-p', project, 'down', '--volumes', '--remove-orphans'], { quiet: true });
    checks.containersAndVolumesCleaned = down.status === 0;
    for (const image of [backendImage, frontendImage]) docker(['image', 'rm', image], { quiet: true });
    if (fs.existsSync(path.join(deployment, 'installation.log'))) fs.copyFileSync(path.join(deployment, 'installation.log'), path.join(source, 'local-data/host-bind-smoke-20261212-private.log'));
  }
  if (temporary) {
    const resolved = fs.realpathSync(temporary);
    if (path.dirname(resolved) !== fs.realpathSync(os.tmpdir()) || !path.basename(resolved).startsWith('tyravex-host-bind-test-20261212-')) throw new Error('UNSAFE_TEST_CLEANUP');
    fs.rmSync(resolved, { recursive: true, force: true }); checks.temporaryFilesCleaned = true;
  }
}
let failure;
main().catch(error => { failure = error.message; process.exitCode = 1; }).finally(async () => {
  try { await cleanup(); } catch { failure = failure || 'TEST_CLEANUP_FAILED'; process.exitCode = 1; }
  fs.writeFileSync(evidence, JSON.stringify({ project, backendImage, frontendImage, phases, checks, passed: !failure, ...(failure ? { failure } : {}) }, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ passed: !failure, failure: failure || null, checks }));
});
