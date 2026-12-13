const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { readiness, requiredPorts, probePort } = require('../readiness.cjs');
const { dockerEnvironment } = require('../docker-environment.cjs');
const proposal = { directory: path.join(os.tmpdir(), 'future-panel'), bind: '127.0.0.1', port: 18080, caddy: true, proxy: 'automatic' };
function command(args) {
  if (args[0] === '--version') return 'Docker version 29.0.0, build private-value';
  if (args[0] === 'compose') return '2.40.0';
  if (args[0] === 'context') return JSON.stringify('unix:///var/run/docker.sock');
  return JSON.stringify({ version: '29.0.0', architecture: 'x86_64', os: 'linux', ignoredSecret: 'never-output-this' });
}
test('readiness reports whitelisted versions, disk and host ports without raw command output', async () => {
  const report = await readiness(proposal, { command, disk: () => 10 * 1024 ** 3, probePort: async () => 'available' });
  assert.equal(report.ready, true); assert.equal(report.backendPublished, false);
  assert.equal(report.ports.length, 4); assert.equal(report.docker.composeVersion, '2.40.0');
  assert.doesNotMatch(JSON.stringify(report), /private-value|never-output-this|docker.sock/);
});
test('missing tools, unsupported architecture, low disk and busy ports block apply', async () => {
  const report = await readiness(proposal, { command: args => args[0] === 'info' ? JSON.stringify({ version: '29.0.0', architecture: 'untrusted', os: 'windows' }) : null, disk: () => 100, probePort: async () => 'unavailable' });
  assert.equal(report.ready, false);
  for (const code of ['DOCKER_UNAVAILABLE', 'COMPOSE_V2_REQUIRED', 'LINUX_AMD64_OR_ARM64_ENGINE_REQUIRED', 'INSUFFICIENT_DISK', 'HOST_PORT_UNAVAILABLE']) assert.ok(report.blockers.includes(code));
});
test('external proxy requires no public Caddy ports and remote Docker is rejected', async () => {
  const candidate = { ...proposal, caddy: false, proxy: 'external' };
  assert.equal(requiredPorts(candidate).length, 1);
  const report = await readiness(candidate, { command: args => args[0] === 'context' ? JSON.stringify('ssh://private-credential@example.test') : command(args), disk: () => 10 * 1024 ** 3, probePort: async () => 'available' });
  assert.ok(report.blockers.includes('LOCAL_DOCKER_ENGINE_REQUIRED'));
  assert.doesNotMatch(JSON.stringify(report), /private-credential/);
});
test('real loopback port check detects an occupied socket and disk facts are numeric', async t => {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  assert.equal(await probePort({ host: '127.0.0.1', port: server.address().port, protocol: 'tcp' }), 'unavailable');
  const report = await readiness({ ...proposal, caddy: false }, { command, probePort: async () => 'available' });
  assert.equal(typeof report.disk.availableBytes, 'number');
  assert.ok(fs.statfsSync(os.tmpdir()).bsize > 0);
});
test('ambient application and Compose settings cannot override the prepared deployment', () => {
  assert.deepEqual(dockerEnvironment({ PATH: 'tools', COMPOSE_FILE: '/application/compose.yml', COMPOSE_PROJECT_NAME: 'existing', DATABASE_URL: 'secret', POSTGRES_PASSWORD: 'secret', TYRAVEX_HTTP_PORT: '5432', DOCKER_CONTEXT: 'desktop-linux' }), { PATH: 'tools', DOCKER_CONTEXT: 'desktop-linux' });
});
