const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { isIP } = require('node:net');
function gatewayBind(publicUrl) { const url = new URL(publicUrl), host = url.hostname.replace(/^\[|\]$/g, ''); return url.protocol === 'http:' && isIP(host) && (host.startsWith('127.') || host === '::1' || /^::ffff:7f/.test(host)) ? host : '127.0.0.1'; }
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2' };
function upstreamPath(raw) {
  if (raw.split('?')[0] === '/api' || raw.startsWith('/api/')) return raw.slice(4) || '/';
  if (raw.startsWith('/socket.io/') || raw.split('?')[0] === '/agent/v1/ws') return raw;
  return null;
}
function headers(request, publicUrl) {
  const result = { ...request.headers, 'x-forwarded-proto': new URL(publicUrl).protocol.slice(0, -1), 'x-forwarded-for': request.socket.remoteAddress || '127.0.0.1' };
  delete result.forwarded; delete result['x-real-ip']; delete result['proxy-authorization'];
  return result;
}
function filePath(root, raw) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(raw, 'http://localhost').pathname); } catch { return null; }
  if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(part => part.startsWith('.'))) return null;
  const target = path.resolve(root, '.' + pathname);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  for (let cursor = target; cursor !== root; cursor = path.dirname(cursor)) if (fs.existsSync(cursor) && fs.lstatSync(cursor).isSymbolicLink()) return null;
  return target;
}
function createGateway({ frontendDirectory, backendPort, publicUrl }) {
  const root = fs.realpathSync(frontendDirectory);
  const server = http.createServer((request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const mapped = upstreamPath(request.url || '/');
    if (mapped !== null) {
      const proxy = http.request({ hostname: '127.0.0.1', port: backendPort, path: mapped, method: request.method, headers: headers(request, publicUrl) }, upstream => {
        response.writeHead(upstream.statusCode || 502, upstream.headers); upstream.pipe(response);
      });
      proxy.setTimeout(90000, () => proxy.destroy());
      proxy.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
      request.on('aborted', () => proxy.destroy()); request.pipe(proxy); return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
    let target = filePath(root, request.url || '/');
    if (!target) { response.writeHead(400); response.end(); return; }
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      if (path.extname(target)) { response.writeHead(404); response.end(); return; }
      target = path.join(root, 'index.html');
    }
    response.setHeader('Content-Type', types[path.extname(target)] || 'application/octet-stream');
    response.setHeader('Cache-Control', path.extname(target) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable');
    if (request.method === 'HEAD') { response.end(); return; }
    const stream = fs.createReadStream(target); stream.on('error', () => { if (!response.headersSent) response.writeHead(404); response.end(); }); stream.pipe(response);
  });
  server.on('upgrade', (request, socket, head) => {
    const mapped = upstreamPath(request.url || '/');
    if (mapped === null) { socket.destroy(); return; }
    const proxy = http.request({ hostname: '127.0.0.1', port: backendPort, path: mapped, headers: headers(request, publicUrl) });
    proxy.on('upgrade', (upstream, remote, remoteHead) => {
      socket.write(`HTTP/1.1 ${upstream.statusCode} Switching Protocols\r\n` + Object.entries(upstream.headers).flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map(item => `${key}: ${item}\r\n`)).join('') + '\r\n');
      if (remoteHead.length) socket.write(remoteHead); if (head.length) remote.write(head);
      remote.on('error', () => socket.destroy()); socket.on('error', () => remote.destroy()); socket.on('close', () => remote.destroy()); remote.on('close', () => socket.destroy()); socket.pipe(remote).pipe(socket);
    });
    proxy.on('response', upstream => { upstream.resume(); socket.destroy(); }); proxy.on('error', () => socket.destroy()); proxy.end();
  });
  return server;
}
module.exports = { createGateway, upstreamPath, headers, filePath, gatewayBind };
