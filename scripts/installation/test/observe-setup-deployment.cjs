const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { dockerEnvironment } = require('../docker-environment.cjs');
const { observeDeployment, reportWriter } = require('./soak-observer.cjs');

function memoryBytes(raw) {
  const match = /^([\d.]+)\s*(B|KiB|MiB|GiB|TiB|kB|MB|GB|TB)\s*\//.exec(raw);
  if (!match) throw new Error('Unrecognized Docker memory sample');
  const units = { B: 1, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4, kB: 1000, MB: 1000 ** 2, GB: 1000 ** 3, TB: 1000 ** 4 };
  return Math.round(Number(match[1]) * units[match[2]]);
}

/** Rotate only the fixture session; replay GET reads once, never an installation or other write. */
function fixtureSession(get, initialHeaders) {
  const cookies = new Map(initialHeaders.Cookie.split(';').map(value => value.trim()).filter(Boolean).map(value => {
    const index = value.indexOf('=');
    return [value.slice(0, index), value.slice(index + 1)];
  }));
  const headers = () => ({ ...initialHeaders, Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') });
  const refresh = async () => {
    const response = await get('/api/auth/refresh', { method: 'POST', headers: headers() });
    if (!response.ok) throw new Error('Isolated fixture session could not be refreshed');
    const updates = response.headers.getSetCookie();
    if (!updates.some(value => value.startsWith('access_token='))) throw new Error('Missing fixture access cookie');
    for (const raw of updates) {
      const value = raw.split(';')[0], index = value.indexOf('=');
      cookies.set(value.slice(0, index), value.slice(index + 1));
    }
    await response.arrayBuffer();
  };
  return { refresh, read: async route => {
    let response = await get(route, { headers: headers() });
    if (response.status === 401) {
      await response.arrayBuffer();
      await refresh();
      response = await get(route, { headers: headers() });
    }
    return response;
  } };
}

async function observeSetupDeployment({ root, project, compose, get, ownerHeaders, seconds }) {
  if (!path.basename(root).startsWith('tyravex-setup-smoke-') || !/^tyravex-setup-test-[a-f0-9]{12}$/.test(project))
    throw new Error('Owned isolated setup fixture required');
  const docker = args => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true, timeout: 30000, env: dockerEnvironment(), stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const containers = ['backend', 'frontend', 'postgres', 'redis'].map(service => {
    const id = compose(['ps', '-q', service]).trim();
    if (!/^[a-f0-9]{64}$/.test(id) || docker(['inspect', '--format', '{{index .Config.Labels "com.docker.compose.project"}}', id]) !== project)
      throw new Error('Isolated container ownership could not be verified');
    return { id, service };
  });
  const directory = path.resolve(__dirname, '../../../local-data', `release-soak-${project}`);
  const record = reportWriter(directory);
  const session = fixtureSession(get, ownerHeaders);
  // Verify renewal up front rather than discovering a broken probe after the one-hour JWT expires.
  await session.refresh();
  console.log(`Starting bounded ${seconds}-second isolated panel observation; report: ${directory}`);
  return observeDeployment({ seconds, record, shouldStop: () => fs.existsSync(path.join(directory, 'stop')), sample: async () => {
    const health = await get('/api/status/health');
    const build = await get('/api/status/build');
    const services = await session.read('/api/services');
    const operations = await session.read('/api/admin/system/operations');
    const value = await health.json();
    if (!health.ok || !build.ok || services.status !== 200 || operations.status !== 200 ||
        value.healthy !== true || value.details?.database?.status !== 'ok' || value.details?.cache?.status !== 'ok')
      throw new Error('Isolated application health check failed');
    await services.arrayBuffer(); await operations.arrayBuffer();
    return { healthy: true, build: await build.json(), containers: containers.map(({ id, service }) => {
      const state = JSON.parse(docker(['inspect', '--format', '{"running":{{.State.Running}},"restarts":{{.RestartCount}}}', id]));
      return { service, ...state, memoryBytes: memoryBytes(docker(['stats', '--no-stream', '--format', '{{.MemUsage}}', id])) };
    }) };
  } });
}

module.exports = { observeSetupDeployment, memoryBytes, fixtureSession };
