const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const dgram = require('node:dgram');
const { spawnSync } = require('node:child_process');

function command(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8', timeout: 5000, maxBuffer: 16384, windowsHide: true, shell: false });
  return result.status === 0 && !result.error ? result.stdout.trim() : null;
}
function version(value) { return typeof value === 'string' ? /\b\d{1,3}\.\d{1,3}\.\d{1,3}(?:[-+][\w.-]{1,60})?\b/.exec(value)?.[0] || null : null; }
function requiredPorts(proposal) {
  return [{ host: proposal.bind, port: proposal.port, protocol: 'tcp', purpose: 'frontend-loopback' }, ...(proposal.caddy ? [
    { host: '0.0.0.0', port: 80, protocol: 'tcp', purpose: 'caddy-http' },
    { host: '0.0.0.0', port: 443, protocol: 'tcp', purpose: 'caddy-https' },
    { host: '0.0.0.0', port: 443, protocol: 'udp', purpose: 'caddy-http3' },
  ] : [])];
}
function probePort(port) {
  return new Promise(resolve => {
    const socket = port.protocol === 'udp' ? dgram.createSocket('udp4') : net.createServer();
    const finish = status => { try { socket.close(); } catch {} resolve(status); };
    socket.once('error', () => finish('unavailable'));
    socket.once('listening', () => finish('available'));
    const timer = setTimeout(() => finish('unknown'), 2000); timer.unref();
    socket.once('close', () => clearTimeout(timer));
    if (port.protocol === 'udp') socket.bind(port.port, port.host);
    else socket.listen({ host: port.host, port: port.port, exclusive: true });
  });
}
async function readiness(proposal, dependencies = {}) {
  const run = dependencies.command || command;
  const disk = dependencies.disk || (directory => { const stat = fs.statfsSync(directory); return Number(stat.bavail) * Number(stat.bsize); });
  const ports = await Promise.all(requiredPorts(proposal).map(async port => ({ ...port, status: await (dependencies.probePort || probePort)(port) })));
  const dockerVersion = version(run(['--version']));
  const composeVersion = version(run(['compose', 'version', '--short']));
  let server = null;
  try { server = JSON.parse(run(['info', '--format', '{"version":"{{.ServerVersion}}","architecture":"{{.Architecture}}","os":"{{.OSType}}"}']) || 'null'); } catch {}
  const serverVersion = version(server?.version);
  let endpoint = null;
  try { endpoint = JSON.parse(run(['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}']) || 'null'); } catch {}
  const localEngine = typeof endpoint === 'string' && /^(unix|npipe):\/\//.test(endpoint) && (!process.env.DOCKER_HOST || /^(unix|npipe):\/\//.test(process.env.DOCKER_HOST));
  const architecture = ['amd64', 'x86_64', 'arm64', 'aarch64'].includes(server?.architecture) ? server.architecture : null;
  let availableBytes = null;
  try { const measured = disk(path.dirname(proposal.directory)); if (Number.isFinite(measured) && measured >= 0) availableBytes = measured; } catch {}
  const blockers = [];
  const warnings = [];
  if (!dockerVersion || !serverVersion) blockers.push('DOCKER_UNAVAILABLE');
  if (!localEngine) blockers.push('LOCAL_DOCKER_ENGINE_REQUIRED');
  if (!composeVersion || Number(composeVersion.split('.')[0]) < 2) blockers.push('COMPOSE_V2_REQUIRED');
  if (server && (server.os !== 'linux' || !architecture)) blockers.push('LINUX_AMD64_OR_ARM64_ENGINE_REQUIRED');
  if (availableBytes === null) blockers.push('DISK_CHECK_UNAVAILABLE');
  else if (availableBytes < 1024 ** 3) blockers.push('INSUFFICIENT_DISK');
  else if (availableBytes < 5 * 1024 ** 3) warnings.push('LOW_DISK_SPACE');
  if (ports.some(p => p.status !== 'available')) blockers.push('HOST_PORT_UNAVAILABLE');
  if (proposal.proxy === 'external') warnings.push('EXTERNAL_PROXY_TLS_AND_FORWARDING_REQUIRE_OPERATOR_CONFIGURATION');
  warnings.push('PORT_CHECK_IS_A_POINT_IN_TIME_CHECK', 'DNS_FIREWALL_AND_CERTIFICATE_ISSUANCE_REQUIRE_TARGET_HOST_VALIDATION');
  return { ready: blockers.length === 0, host: { platform: os.platform(), architecture: os.arch(), nodeVersion: process.versions.node },
    docker: { version: dockerVersion, serverVersion, composeVersion, architecture, os: server?.os === 'linux' ? 'linux' : null, localEngine },
    disk: { availableBytes, minimumBytes: 1024 ** 3 }, ports, backendPublished: false, blockers, warnings };
}
module.exports = { readiness, requiredPorts, probePort };
