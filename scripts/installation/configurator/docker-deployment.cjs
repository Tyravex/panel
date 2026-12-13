const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { plan, prepare } = require('../install.cjs');
const { readiness } = require('../readiness.cjs');
const { noLinks } = require('../protected-files.cjs');
const { gatewayBind } = require('../../../deployment/native/gateway.cjs');
function proposal(config, sourceRoot) {
  const localHttp = new URL(config.publicUrl).protocol === 'http:';
  const options = { '--directory': config.directory, '--url': localHttp ? `http://127.0.0.1:${config.httpPort}` : config.publicUrl, '--source': sourceRoot, '--mode': config.mode };
  if (config.mode === 'advanced') options['--proxy'] = config.proxy;
  const result = plan(options);
  return { options, proposal: { ...result, url: config.publicUrl, hostname: new URL(config.publicUrl).hostname, bind: gatewayBind(config.publicUrl), external: config.infrastructure === 'external', port: config.httpPort, proxy: config.proxy, caddy: new URL(config.publicUrl).protocol === 'https:' && config.proxy === 'automatic' } };
}
async function inspect(config, options = {}) {
  const { proposal: candidate } = proposal(config, options.sourceRoot || require('./deployment.cjs').sourceRoot);
  const report = await (options.dockerReadiness || readiness)(candidate);
  return [...report.blockers.map(code => ({ key: 'docker', status: 'failed', code })),
    ...report.warnings.map(code => ({ key: 'docker', status: 'warning', code })),
    ...(report.ready ? [{ key: 'docker', status: 'passed', code: 'DOCKER_HOST_READY' }] : [])];
}
function actions(config) { return ['PREPARE_DOCKER_DEPLOYMENT', 'BUILD_PANEL_IMAGES', config.dataDirectory ? 'INITIALIZE_NEW_DATA_BIND' : 'CREATE_NEW_DATA_VOLUME', 'CHECK_EMPTY_DATABASE', 'APPLY_BUNDLED_MIGRATIONS', 'START_AND_VERIFY_DEPLOYMENT']; }
function customData(config, directory) {
  if (!config.dataDirectory) return;
  const data = noLinks(config.dataDirectory);
  if (fs.existsSync(data)) throw new Error('DATA_DIRECTORY_ALREADY_EXISTS');
  if (data.startsWith(directory + path.sep)) fs.mkdirSync(path.dirname(data), { recursive: true, mode: 0o700 });
  fs.mkdirSync(data, { mode: 0o700 });
  const id = randomUUID();
  fs.writeFileSync(path.join(data, '.tyravex-new-data.json'), JSON.stringify({ purpose: 'tyravex-new-empty-data', id }), { flag: 'wx', mode: 0o600 });
  const initialize = `const fs=require('fs');const p='/owned';const names=fs.readdirSync(p);if(names.length!==1||names[0]!=='.tyravex-new-data.json')throw Error('NOT_NEW_EMPTY_DATA');const m=JSON.parse(fs.readFileSync(p+'/'+names[0]));if(m.purpose!=='tyravex-new-empty-data'||m.id!==process.env.TYRAVEX_NEW_DATA_ID)throw Error('WRONG_DATA_MARKER');fs.chownSync(p,1000,1000);fs.chmodSync(p,0o700);fs.unlinkSync(p+'/'+names[0]);`;
  const writeCheck = `const fs=require('fs');const p='/owned/.tyravex-write-check';const fd=fs.openSync(p,'wx',0o600);fs.closeSync(fd);fs.unlinkSync(p);`;
  const bind = { type: 'bind', source: data.replaceAll('\\', '/').replaceAll('$', '$$'), target: '/owned' };
  const body = { services: {
    backend: { volumes: [{ ...bind, target: '/app/apps/backend/storage' }] },
    'initialize-new-data': { image: '${TYRAVEX_BACKEND_IMAGE}', profiles: ['installation-data'], user: '0:0', network_mode: 'none', read_only: true, cap_drop: ['ALL'], cap_add: ['CHOWN', 'FOWNER', 'DAC_OVERRIDE'], security_opt: ['no-new-privileges:true'], environment: { TYRAVEX_NEW_DATA_ID: id }, volumes: [bind], command: ['node', '-e', initialize] },
    'check-new-data': { image: '${TYRAVEX_BACKEND_IMAGE}', profiles: ['installation-data'], user: '1000:1000', network_mode: 'none', read_only: true, cap_drop: ['ALL'], security_opt: ['no-new-privileges:true'], volumes: [bind], command: ['node', '-e', writeCheck] },
  } };
  // JSON is valid YAML and avoids shell/CSV/path interpolation in the bind source.
  fs.writeFileSync(path.join(directory, 'compose.custom-data.yml'), JSON.stringify(body, null, 2), { flag: 'wx', mode: 0o600 });
  const env = path.join(directory, '.env');
  const text = fs.readFileSync(env, 'utf8').replace(/^(COMPOSE_FILE='[^']*)'/m, `$1${path.delimiter}compose.custom-data.yml'`);
  fs.writeFileSync(env, text, { mode: 0o600 });
}
async function waitHealth(url, options = {}) {
  const until = Date.now() + (options.healthTimeout || 120000);
  while (Date.now() < until) {
    try { const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'error' }); if (response.ok && typeof (await response.json()).required === 'boolean') return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('DEPLOYMENT_HEALTH_CHECK_FAILED');
}
async function apply(config, options) {
  const { environment, connections } = require('./deployment.cjs');
  const prepared = proposal(config, options.sourceRoot);
  options.phase('PREPARING');
  prepare(prepared.options, prepared.proposal, null, { environment: environment(config, true) });
  customData(config, config.directory);
  if (config.infrastructure === 'external') {
    const extra = { services: { backend: { extra_hosts: ['host.docker.internal:host-gateway'] }, migrate: { extra_hosts: ['host.docker.internal:host-gateway'] } } };
    fs.writeFileSync(path.join(config.directory, 'compose.external-host.yml'), JSON.stringify(extra), { flag: 'wx', mode: 0o600 });
    const env = path.join(config.directory, '.env'); fs.writeFileSync(env, fs.readFileSync(env, 'utf8').replace(/^(COMPOSE_FILE='[^']*)'/m, `$1${path.delimiter}compose.external-host.yml'`), { mode: 0o600 });
  }
  const run = args => options.run('docker', args, { cwd: config.directory, logFile: path.join(config.directory, 'installation.log') });
  await run(['compose', 'config', '--quiet']);
  options.phase('BUILDING'); await run(['compose', 'build', 'backend', 'frontend']);
  if (config.dataDirectory) {
    await run(['compose', '--profile', 'installation-data', 'run', '--rm', '--no-deps', '--pull', 'never', 'initialize-new-data']);
    await run(['compose', '--profile', 'installation-data', 'run', '--rm', '--no-deps', '--pull', 'never', 'check-new-data']);
  }
  if (config.infrastructure === 'managed') await run(['compose', 'up', '-d', '--wait', 'postgres', 'redis']);
  options.phase('CHECKING_DATABASE');
  if ((await connections(config, options)).some(check => check.status === 'failed')) throw new Error('CONNECTION_CHECK_FAILED');
  await run(['compose', 'run', '--rm', '--no-deps', 'migrate', 'node', '../../deployment/native/check-connections.cjs']);
  await run(['compose', 'run', '--rm', '--no-deps', 'migrate', 'node', '../../deployment/docker/check-fresh-database.cjs']);
  options.phase('MIGRATING'); await run(['compose', 'run', '--rm', '--no-deps', 'migrate']);
  options.phase('STARTING'); await run(['compose', 'up', '-d', '--wait', '--wait-timeout', '120']);
  options.phase('VERIFYING');
  const wait = options.waitForHealth || waitHealth;
  const bind = prepared.proposal.bind;
  await wait(`http://${bind.includes(':') ? `[${bind}]` : bind}:${config.httpPort}/api/setup/status`, options);
  if (prepared.proposal.caddy) await wait(`${config.publicUrl}/api/setup/status`, options);
}
module.exports = { inspect, apply, actions, proposal, customData, waitHealth };
