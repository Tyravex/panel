const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { createGateway, gatewayBind } = require('./gateway.cjs');
const control = require('./control.cjs');
const { inheritedEnvironment } = require('./environment.cjs');
function configuration(directory) {
  const config = JSON.parse(fs.readFileSync(path.join(directory, 'native.json'), 'utf8'));
  const environmentFile = path.join(directory, 'environment.json');
  const stat = fs.lstatSync(environmentFile);
  if (!stat.isFile() || stat.isSymbolicLink() || (process.platform !== 'win32' && (stat.mode & 0o077))) throw new Error('NATIVE_ENVIRONMENT_NOT_PRIVATE');
  const environment = JSON.parse(fs.readFileSync(environmentFile, 'utf8'));
  if (config.version !== 1 || !/^[a-f0-9-]{36}$/.test(config.deploymentId || '') || !Number.isInteger(config.httpPort) || !Number.isInteger(config.backendPort) || config.httpPort === config.backendPort || environment.HTTP_BIND_HOST !== '127.0.0.1' || environment.PORT !== String(config.backendPort)) throw new Error('NATIVE_CONFIGURATION_INVALID');
  return { config, environment };
}
function runtimeDirectory(directory, config) {
  const runtime = config.runtimeDirectory ? path.resolve(config.runtimeDirectory) : path.join(directory, 'runtime');
  if (config.runtimeDirectory && runtime !== path.join(directory, 'runtime') && !runtime.startsWith(path.join(directory,'releases') + path.sep)) throw new Error('NATIVE_RUNTIME_PATH_INVALID');
  for(let p=runtime;p!==path.dirname(p);p=path.dirname(p)) if(fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink()) throw new Error('NATIVE_RUNTIME_PATH_INVALID');
  if(!fs.existsSync(path.join(runtime,'apps/backend/dist/src/main.js'))) throw new Error('NATIVE_RUNTIME_PATH_INVALID');
  return runtime;
}
async function supervise(directory, options = {}) {
  directory = fs.realpathSync(directory);
  const { config, environment } = configuration(directory);
  const runtime = runtimeDirectory(directory, config);
  const instanceId = process.env.TYRAVEX_NATIVE_LAUNCH_ID;
  if (!/^[a-f0-9-]{36}$/.test(instanceId || '')) throw new Error('NATIVE_LAUNCH_ID_REQUIRED');
  const token = randomBytes(32).toString('hex');
  const children = [];
  let gateway, status = 'starting', stopping = false;
  const controller = http.createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store'); response.setHeader('Content-Type', 'application/json');
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === '/identity' && /^[a-f0-9]{48}$/.test(url.searchParams.get('challenge') || '')) {
      response.end(JSON.stringify({ instanceId, status, proof: control.proof(token, instanceId, url.searchParams.get('challenge')) })); return;
    }
    if (request.method === 'POST' && url.pathname === '/stop' && control.equal(request.headers.authorization, `Bearer ${token}`)) {
      response.end(JSON.stringify({ stopping: true })); setTimeout(() => shutdown(), 20); return;
    }
    response.writeHead(403); response.end('{}');
  });
  const shutdown = async () => {
    if (stopping) return; stopping = true; status = 'stopping';
    gateway?.closeAllConnections?.(); gateway?.close();
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await new Promise(resolve => setTimeout(resolve, 500));
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    const until = Date.now() + 2000;
    while (Date.now() < until && children.some(child => child.pid && child.exitCode === null && child.signalCode === null)) await new Promise(resolve => setTimeout(resolve, 50));
    if (children.some(child => child.pid && child.exitCode === null && child.signalCode === null)) { status = 'failed'; stopping = false; return; }
    controller.close(); controller.closeAllConnections?.();
    try { const record = control.read(directory); if (record.instanceId === instanceId && control.equal(record.token, token)) fs.unlinkSync(control.file(directory)); } catch {}
  };
  const start = (file, args, extraEnvironment = {}) => {
    const inherited = inheritedEnvironment();
    const child = (options.spawn || spawn)(file, args, { cwd: path.join(runtime, 'apps/backend'), env: { ...inherited, ...extraEnvironment }, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, shell: false });
    children.push(child);
    child.once('error', () => { status = 'failed'; shutdown(); });
    child.once('exit', () => { if (!stopping) { status = 'failed'; shutdown(); } });
    return child;
  };
  try {
    await new Promise((resolve, reject) => { controller.once('error', reject); controller.listen(0, '127.0.0.1', resolve); });
    fs.writeFileSync(control.file(directory), JSON.stringify({ version: 1, deploymentId: config.deploymentId, instanceId, port: controller.address().port, token }), { flag: 'wx', mode: 0o600 });
    start(process.execPath, [path.join(runtime, 'apps/backend/dist/src/main.js')], environment);
    const until = Date.now() + 120000;
    let healthy = false;
    while (Date.now() < until && status === 'starting') {
      try { const result = await fetch(`http://127.0.0.1:${config.backendPort}/setup/status`, { signal: AbortSignal.timeout(2000), redirect: 'error' }); if (result.ok && typeof (await result.json()).required === 'boolean') { healthy = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!healthy) throw new Error('NATIVE_BACKEND_NOT_READY');
    gateway = createGateway({ frontendDirectory: path.join(runtime, 'apps/frontend/dist'), backendPort: config.backendPort, publicUrl: config.publicUrl });
    await new Promise((resolve, reject) => { gateway.once('error', reject); gateway.listen(config.httpPort, gatewayBind(config.publicUrl), resolve); });
    if (config.caddy) start('caddy', ['run', '--config', path.join(directory, 'Caddyfile'), '--adapter', 'caddyfile'], { XDG_DATA_HOME: path.join(config.dataDirectory, 'caddy'), XDG_CONFIG_HOME: path.join(config.dataDirectory, 'caddy-config') });
    status = 'ready';
    process.once('SIGINT', shutdown); process.once('SIGTERM', shutdown);
    return { shutdown };
  } catch (error) { status = 'failed'; await shutdown(); throw error; }
}
if (require.main === module) supervise(process.argv[2]).catch(() => { console.error('NATIVE_RUNTIME_FAILED'); process.exitCode = 1; });
module.exports = { supervise, configuration, runtimeDirectory };
