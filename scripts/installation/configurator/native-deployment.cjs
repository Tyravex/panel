const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { probePort, requiredPorts } = require('../readiness.cjs');
const { noLinks } = require('../protected-files.cjs');
const { gatewayBind } = require('../../../deployment/native/gateway.cjs');
const excluded = new Set(['.git', '.github', '.codex', '.agents', '.aws', '.ssh', '.vscode', 'node_modules']);
const outputs = new Set(['dist', 'build', 'coverage', '.tmp', '.cache', '.vite']);
const runtimePaths = ['apps/backend/storage', 'apps/backend/local-data', 'apps/backend/logs', 'apps/backend/backups', 'apps/frontend/local-data'];
function copySources(source, destination) {
  fs.mkdirSync(destination, { mode: 0o700 });
  const allowed = ['apps', 'packages', 'plugins', 'scripts', 'deployment', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.base.json', 'tsconfig.json', 'LICENSE'];
  const copy = (from, to) => {
    const name = path.basename(from);
    const relative = path.relative(source, from).split(path.sep).join('/');
    const code = /^(?:apps|packages)\/[^/]+\/src(?:\/|$)/.test(relative);
    if (excluded.has(name) || (!code && outputs.has(name)) || runtimePaths.some(root => relative === root || relative.startsWith(root + '/')) || name === '.npmrc' || name === '.env' || name.startsWith('.env.') || /\.(?:pem|key|pfx|p12|secret|log|tsbuildinfo|sqlite\d*|db|tvxbackup|zip|tgz)$/i.test(name)) return;
    const stat = fs.lstatSync(from);
    if (stat.isSymbolicLink()) throw new Error('SOURCE_LINK_REJECTED');
    if (stat.isDirectory()) { fs.mkdirSync(to, { mode: 0o700 }); for (const child of fs.readdirSync(from).sort()) copy(path.join(from, child), path.join(to, child)); }
    else if (stat.isFile()) fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    else throw new Error('SOURCE_FILE_REJECTED');
  };
  for (const name of allowed) if (fs.existsSync(path.join(source, name))) copy(path.join(source, name), path.join(destination, name));
}
function packageManager() {
  if (process.platform === 'win32') {
    const pinned = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../package.json'), 'utf8')).packageManager;
    const version = /^pnpm@(\d+\.\d+\.\d+)$/.exec(pinned || '')?.[1];
    if (version) for (const home of [process.env.PNPM_HOME, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'pnpm')].filter(Boolean)) {
      const executable = path.join(home, '.tools/pnpm-exe', version, 'pnpm.exe');
      if (fs.existsSync(executable) && fs.lstatSync(executable).isFile()) return { file: executable, prefix: [] };
    }
  }
  const corepack = path.join(path.dirname(process.execPath), 'node_modules/corepack/dist/corepack.js');
  if (fs.existsSync(corepack)) return { file: process.execPath, prefix: [corepack, 'pnpm'] };
  if (process.platform !== 'win32') return { file: 'pnpm', prefix: [] };
  throw new Error('PNPM_OR_COREPACK_REQUIRED');
}
function command(file, args) {
  const { safeEnvironment } = require('./deployment.cjs');
  const result = spawnSync(file, args, { encoding: 'utf8', timeout: 5000, windowsHide: true, shell: false,
    env: safeEnvironment({ COREPACK_ENABLE_NETWORK: '0', COREPACK_ENABLE_AUTO_PIN: '0', npm_config_manage_package_manager_versions: 'false' }) });
  return result.status === 0 && !result.error ? result.stdout.trim() : null;
}
async function inspect(config, options = {}) {
  const checks = [];
  const [major, minor] = process.versions.node.split('.').map(Number);
  checks.push({ key: 'node', status: major > 22 || (major === 22 && minor >= 12) ? 'passed' : 'failed', code: 'NODE_22_12_REQUIRED' });
  try { const pm = (options.packageManager || packageManager)(); const version = (options.command || command)(pm.file, [...pm.prefix, '--version']); const pending = !version && pm.prefix.some(part => part.endsWith('corepack.js')); checks.push({ key: 'pnpm', status: /^10\./.test(version || '') ? 'passed' : pending ? 'warning' : 'failed', code: pending ? 'PNPM_DOWNLOAD_PENDING' : 'PNPM_10_REQUIRED' }); } catch { checks.push({ key: 'pnpm', status: 'failed', code: 'PNPM_10_REQUIRED' }); }
  let bytes = 0;
  try { const stat = fs.statfsSync(path.dirname(config.directory)); bytes = Number(stat.bavail) * Number(stat.bsize); } catch {}
  checks.push({ key: 'disk', status: bytes >= 5 * 1024 ** 3 ? 'passed' : 'failed', code: 'NATIVE_BUILD_DISK_REQUIRED' });
  if (config.infrastructure !== 'external') checks.push({ key: 'infrastructure', status: 'failed', code: 'NATIVE_EXTERNAL_INFRASTRUCTURE_REQUIRED' });
  const caddy = new URL(config.publicUrl).protocol === 'https:' && config.proxy === 'automatic';
  if (caddy) checks.push({ key: 'caddy', status: (options.command || command)('caddy', ['version']) ? 'passed' : 'failed', code: 'CADDY_REQUIRED' });
  const ports = [{ host: '127.0.0.1', port: config.backendPort, protocol: 'tcp' }, ...requiredPorts({ bind: gatewayBind(config.publicUrl), port: config.httpPort, caddy })];
  for (const port of ports) checks.push({ key: `port-${port.protocol}-${port.port}`, status: await (options.probePort || probePort)(port) === 'available' ? 'passed' : 'failed', code: 'HOST_PORT_AVAILABLE' });
  if (config.proxy === 'external') checks.push({ key: 'proxy', status: 'warning', code: 'EXTERNAL_PROXY_REQUIRES_OPERATOR_CONFIGURATION' });
  if (caddy) checks.push({ key: 'https', status: 'warning', code: 'DNS_FIREWALL_CERTIFICATE_VALIDATION_REQUIRED' });
  return checks;
}
function actions() { return ['COPY_ACTUAL_SOURCES', 'INSTALL_FROZEN_DEPENDENCIES', 'BUILD_ISOLATED_NATIVE_RUNTIME', 'CHECK_EMPTY_DATABASE', 'APPLY_BUNDLED_MIGRATIONS', 'START_PRIVATE_BACKEND_AND_GATEWAY', 'VERIFY_DEPLOYMENT_HEALTH']; }
function prepare(config, source) {
  const { environment } = require('./deployment.cjs');
  fs.mkdirSync(config.directory, { mode: 0o700 });
  const data = noLinks(config.dataDirectory || path.join(config.directory, 'data'));
  if (fs.existsSync(data)) throw new Error('DATA_DIRECTORY_ALREADY_EXISTS');
  if (data.startsWith(config.directory + path.sep)) fs.mkdirSync(path.dirname(data), { recursive: true, mode: 0o700 });
  fs.mkdirSync(data, { mode: 0o700 });
  fs.mkdirSync(path.join(config.directory, 'logs'), { mode: 0o700 });
  const secret = () => randomBytes(32).toString('hex');
  const token = secret();
  const env = { ...environment(config), NODE_ENV: new URL(config.publicUrl).protocol === 'https:' ? 'production' : 'development', PORT: String(config.backendPort), HTTP_BIND_HOST: '127.0.0.1', TRUSTED_PROXY_IPS: '127.0.0.1',
    PANEL_PUBLIC_URL: config.publicUrl, CORS_ORIGIN: config.publicUrl, JWT_SECRET: secret(), JWT_REFRESH_SECRET: secret(), SERVICE_ENVIRONMENT_KEY: secret(), PANEL_SECURITY_KEY: randomBytes(32).toString('base64'), PANEL_BACKUP_KEY: randomBytes(32).toString('base64'),
    TYRAVEX_INSTALLATION_MODE: config.mode, TYRAVEX_PROXY_MODE: config.proxy, TYRAVEX_HTTP_PORT: String(config.httpPort), TYRAVEX_HTTP_BIND: gatewayBind(config.publicUrl),
    TYRAVEX_SETUP_ENABLED: 'true', TYRAVEX_SETUP_TOKEN_MATERIAL: token, TYRAVEX_SETUP_TOKEN_FILE: path.join(data, '.installation-token'), TYRAVEX_DATA_DIRECTORY: data,
    PANEL_BACKUP_DIRECTORY: path.join(data, 'panel-backups'), PANEL_BRANDING_DIRECTORY: path.join(data, 'branding'), ARTWORK_DIRECTORY: path.join(data, 'artwork'), TYRAVEX_PLUGIN_STORAGE_DIR: path.join(data, 'plugins') };
  fs.writeFileSync(path.join(config.directory, 'environment.json'), JSON.stringify(env, null, 2), { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(config.directory, 'setup-token'), token + '\n', { flag: 'wx', mode: 0o600 });
  const native = { version: 1, deploymentId: randomUUID(), publicUrl: config.publicUrl, httpPort: config.httpPort, backendPort: config.backendPort, dataDirectory: data, caddy: new URL(config.publicUrl).protocol === 'https:' && config.proxy === 'automatic' };
  fs.writeFileSync(path.join(config.directory, 'native.json'), JSON.stringify(native, null, 2), { flag: 'wx', mode: 0o600 });
  if (native.caddy) fs.writeFileSync(path.join(config.directory, 'Caddyfile'), `${new URL(config.publicUrl).hostname} {\n reverse_proxy 127.0.0.1:${config.httpPort}\n}\n`, { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(config.directory, 'start.cjs'), `require('./runtime/deployment/native/launcher.cjs').start(__dirname).then(()=>console.log('Native deployment is ready.')).catch(()=>{console.error('NATIVE_START_FAILED');process.exitCode=1;});\n`, { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(config.directory, 'stop.cjs'), `require('./runtime/deployment/native/launcher.cjs').stop(__dirname).then(()=>console.log('Owned native deployment stopped.')).catch(()=>{console.error('NATIVE_STOP_NOT_CONFIRMED');process.exitCode=1;});\n`, { flag: 'wx', mode: 0o600 });
  copySources(source, path.join(config.directory, 'runtime'));
  return env;
}
async function apply(config, options) {
  const { connections } = require('./deployment.cjs');
  options.phase('PREPARING'); const env = prepare(config, options.sourceRoot);
  const runtime = path.join(config.directory, 'runtime');
  const pm = (options.packageManager || packageManager)();
  const buildEnv = { DATABASE_URL: 'postgresql://build:unused@127.0.0.1:1/build', REDIS_URL: 'redis://127.0.0.1:1', NODE_ENV: 'development', COREPACK_ENABLE_AUTO_PIN: '0', COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', COREPACK_ENABLE_PROJECT_SPEC: '1' };
  const run = (args, environment = buildEnv) => options.run(pm.file, [...pm.prefix, ...args], { cwd: runtime, env: environment, logFile: path.join(config.directory, 'logs/installation.log') });
  options.phase('DEPENDENCIES'); await run(['install', '--frozen-lockfile']);
  options.phase('BUILDING');
  await run(['--filter', 'backend', 'prisma:generate']);
  await run(['--filter', '@shared/types', 'build']);
  await run(['--filter', 'backend', 'build']);
  await run(['--filter', 'frontend', 'build']);
  options.phase('CHECKING_DATABASE');
  if ((await connections(config, options)).some(check => check.status === 'failed')) throw new Error('CONNECTION_CHECK_FAILED');
  await options.run(process.execPath, [path.join(runtime, 'deployment/native/check-connections.cjs')], { cwd: path.join(runtime, 'apps/backend'), env, logFile: path.join(config.directory, 'logs/installation.log') });
  await options.run(process.execPath, [path.join(runtime, 'deployment/docker/check-fresh-database.cjs')], { cwd: path.join(runtime, 'apps/backend'), env, logFile: path.join(config.directory, 'logs/installation.log') });
  options.phase('MIGRATING'); await run(['--filter', 'backend', 'exec', 'prisma', 'migrate', 'deploy'], env);
  options.phase('STARTING');
  const launcher = options.startRuntime ? null : require(path.join(runtime, 'deployment/native/launcher.cjs'));
  await (options.startRuntime || launcher.start)(config.directory);
  options.phase('VERIFYING');
  const wait = options.waitForHealth || require('./docker-deployment.cjs').waitHealth;
  try {
    const bind = gatewayBind(config.publicUrl);
    await wait(`http://${bind.includes(':') ? `[${bind}]` : bind}:${config.httpPort}/api/setup/status`, options);
    if (new URL(config.publicUrl).protocol === 'https:' && config.proxy === 'automatic') await wait(`${config.publicUrl}/api/setup/status`, options);
  } catch (error) { if (!options.startRuntime) await launcher.stop(config.directory).catch(() => undefined); throw error; }
}
module.exports = { inspect, apply, actions, prepare, copySources, packageManager };
