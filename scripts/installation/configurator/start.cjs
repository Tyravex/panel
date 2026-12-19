const path = require('node:path');
const { spawn } = require('node:child_process');
const { createSession } = require('./session.cjs');
const { createHostSetupServer } = require('./server.cjs');

function options(args) {
  let port = 18081, open = false;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--open' && !open) open = true;
    else if (args[index] === '--port' && /^\d{1,5}$/.test(args[index + 1] || '')) port = Number(args[++index]);
    else throw new Error('INVALID_INSTALLER_OPTION');
  }
  if (port < 1 || port > 65535) throw new Error('INVALID_INSTALLER_PORT');
  return { port, open };
}
function openBrowser(url) {
  const executable = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:/Windows', 'System32/rundll32.exe') : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url];
  const child = spawn(executable, args, { stdio: 'ignore', windowsHide: true });
  child.on('error', () => undefined); child.unref();
}
async function main(args = process.argv.slice(2)) {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error('NODE_22_12_REQUIRED');
  const selected = options(args), session = createSession();
  const server = createHostSetupServer({ session });
  try {
    await new Promise((accept, reject) => { server.once('error', reject); server.listen(selected.port, '127.0.0.1', accept); });
  } catch (error) { session.dispose(); throw error; }
  const url = `http://127.0.0.1:${selected.port}/host-setup`;
  console.log(`Tyravex host configuration: ${url}`);
  console.log(`Host installer code: ${session.token}`);
  console.log(`Host installer code file: ${session.file}`);
  console.log('The installer listens only on this computer. Review and confirm the plan in your browser before any deployment or migration.');
  let closing = false;
  const close = () => {
    if (closing) return; closing = true;
    const finish = () => { server.close(() => { session.dispose(); }); server.closeIdleConnections(); };
    if (!server.installationActive()) return finish();
    console.log('An installation operation is still running. The configurator will close after its result is recorded.');
    const timer = setInterval(() => { if (!server.installationActive()) { clearInterval(timer); finish(); } }, 500);
  };
  process.once('SIGINT', close); process.once('SIGTERM', close);
  if (selected.open) openBrowser(url);
  return { server, session };
}
if (require.main === module) main().catch(error => { console.error(/^[A-Z][A-Z0-9_]{0,80}$/.test(error.message || '') ? error.message : 'HOST_INSTALLER_START_FAILED'); process.exitCode = 1; });
module.exports = { main, options };
