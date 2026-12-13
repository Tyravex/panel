const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const control = require('./control.cjs');
const { inheritedEnvironment } = require('./environment.cjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function stop(directory, options = {}) {
  const record = control.read(directory);
  await control.identity(record, options.request);
  const response = await (options.request || fetch)(`http://127.0.0.1:${record.port}/stop`, { method: 'POST', headers: { Authorization: `Bearer ${record.token}` }, signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (!response.ok) throw new Error('NATIVE_STOP_NOT_CONFIRMED');
  const until = Date.now() + (options.timeout || 10000);
  while (Date.now() < until) { if (!fs.existsSync(control.file(directory))) return { stopped: true }; await sleep(100); }
  throw new Error('NATIVE_STOP_NOT_CONFIRMED');
}
async function start(directory, options = {}) {
  directory = fs.realpathSync(directory);
  const config = JSON.parse(fs.readFileSync(path.join(directory, 'native.json'), 'utf8'));
  if (config.version !== 1) throw new Error('NATIVE_CONFIGURATION_INVALID');
  const runtime = config.runtimeDirectory ? require('./supervisor.cjs').runtimeDirectory(directory, config) : path.join(directory, 'runtime');
  if (fs.existsSync(control.file(directory))) {
    const priorBytes = fs.readFileSync(control.file(directory));
    const record = control.read(directory);
    try { const result = await control.identity(record, options.request); if (result.status === 'ready') return { alreadyRunning: true }; throw new Error('NATIVE_INSTANCE_NOT_READY'); }
    catch (error) {
      // Only a refused connection proves that this old endpoint has no listener. Unknown states are preserved.
      if (error.cause?.code !== 'ECONNREFUSED' && error.code !== 'ECONNREFUSED') throw error;
      if (!fs.readFileSync(control.file(directory)).equals(priorBytes)) throw new Error('NATIVE_CONTROL_CHANGED');
      fs.unlinkSync(control.file(directory));
    }
  }
  const launch = randomUUID();
  const log = fs.openSync(path.join(directory, 'logs/runtime.log'), 'a', 0o600);
  let child;
  try {
    const environment = inheritedEnvironment();
    child = (options.spawn || spawn)(process.execPath, [path.join(runtime, 'deployment/native/supervisor.cjs'), directory], { cwd: directory, env: { ...environment, TYRAVEX_NATIVE_LAUNCH_ID: launch }, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
    child.unref();
  } finally { fs.closeSync(log); }
  let spawnError = false; child.once('error', () => { spawnError = true; });
  const until = Date.now() + (options.timeout || 120000);
  while (Date.now() < until) {
    if (spawnError || child.exitCode !== null && child.exitCode !== undefined) throw new Error('NATIVE_SUPERVISOR_FAILED');
    try { const record = control.read(directory); if (record.instanceId === launch) { const result = await control.identity(record, options.request); if (result.status === 'ready') return { started: true }; if (result.status === 'failed') throw new Error('NATIVE_SUPERVISOR_FAILED'); } } catch (error) { if (error.message === 'NATIVE_SUPERVISOR_FAILED') throw error; }
    await sleep(250);
  }
  // Never kill a PID read from a record, and never retry this installation automatically.
  throw new Error('NATIVE_START_NOT_CONFIRMED');
}
module.exports = { start, stop };
