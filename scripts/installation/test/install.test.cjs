const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parse, plan, prepare } = require('../install.cjs');
const root = path.resolve(__dirname, '../../..');
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-install-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return { directory, target: path.join(directory, 'deployment') };
}
test('default CLI is a read-only plan with explicit database migration disclosure', t => {
  const { target } = fixture(t);
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/installation/install.cjs'), '--directory', target, '--url', 'http://localhost:8080'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Read-only plan/);
  assert.match(result.stdout, /database migrations/);
  assert.equal(fs.existsSync(target), false);
});
test('refuses overwrite, a source checkout target, and public cleartext HTTP', t => {
  const { directory, target } = fixture(t);
  assert.throws(() => plan({ '--directory': directory, '--url': 'http://localhost:8080' }), /already exists/);
  assert.throws(() => plan({ '--directory': path.join(root, 'unsafe-deployment'), '--url': 'http://localhost:8080' }), /outside/);
  assert.throws(() => plan({ '--directory': target, '--url': 'http://panel.example.com' }), /HTTPS/);
  assert.throws(() => parse(['--apply', '--apply']), /duplicate/);
});
test('creates distinct private keys and config without a default password or seed', t => {
  const { target } = fixture(t);
  const options = { '--directory': target, '--url': 'http://localhost:8080' };
  prepare(options, plan(options));
  const env = fs.readFileSync(path.join(target, '.env'), 'utf8');
  const values = Object.fromEntries([...env.matchAll(/^([A-Z_]+)='([^']*)'$/gm)].map(match => [match[1], match[2]]));
  assert.notEqual(values.JWT_SECRET, values.JWT_REFRESH_SECRET);
  assert.equal(Buffer.from(values.PANEL_SECURITY_KEY, 'base64').length, 32);
  assert.equal(Buffer.from(values.PANEL_BACKUP_KEY, 'base64').length, 32);
  assert.equal(Buffer.from(values.PANEL_BACKUP_KEY, 'base64').toString('base64'), values.PANEL_BACKUP_KEY);
  assert.notEqual(values.PANEL_BACKUP_KEY, values.PANEL_SECURITY_KEY);
  assert.equal(values.SERVICE_ENVIRONMENT_KEY.length, 64);
  assert.match(values.COMPOSE_FILE, /compose.managed.yml/);
  assert.equal(values.NODE_ENV, 'development');
  assert.match(fs.readFileSync(path.join(target, 'setup-token'), 'utf8'), /^[a-f0-9]{64}\n$/);
  assert.equal(values.TYRAVEX_SETUP_TOKEN_MATERIAL, fs.readFileSync(path.join(target, 'setup-token'), 'utf8').trim());
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(target, '.env')).mode & 0o077, 0);
  assert.doesNotMatch(env, /OWNER_PASSWORD|ADMIN_PASSWORD/);
  assert.doesNotMatch(fs.readFileSync(path.join(target, 'compose.yml'), 'utf8'), /seed|docker.sock/);
  assert.throws(() => prepare(options, plan(options)), /already exists/);
});
test('external services use only the selected URLs, with no managed database or credential output', t => {
  const { directory, target } = fixture(t);
  const file = path.join(directory, 'external.env');
  fs.writeFileSync(file, 'DATABASE_URL=postgresql://test:test@db:5432/test\nREDIS_URL=redis://cache:6379\nUNRELATED_SECRET=ignored\n', { mode: 0o600 });
  const options = { '--directory': target, '--url': 'https://panel.example.com', '--external-env': file,
    '--mode': 'advanced',
    '--backend-image': 'example/backend:1.0.0', '--frontend-image': 'example/frontend:1.0.0' };
  prepare(options, plan(options));
  const env = fs.readFileSync(path.join(target, '.env'), 'utf8');
  assert.match(env, /NODE_ENV='production'/);
  assert.doesNotMatch(env, /UNRELATED_SECRET|POSTGRES_PASSWORD|compose.managed/);
  assert.equal(fs.existsSync(path.join(target, 'compose.source.yml')), false);
  assert.equal(fs.existsSync(path.join(target, 'compose.https.yml')), true);
});
test('basic derives automatic HTTPS, advanced external proxy publishes only loopback transport', t => {
  const { directory, target } = fixture(t);
  const basic = plan({ '--directory': target, '--url': 'https://panel.example.com' });
  assert.equal(basic.mode, 'basic'); assert.equal(basic.caddy, true);
  assert.throws(() => plan({ '--directory': target, '--url': 'https://panel.example.com', '--proxy': 'external' }), /advanced/);
  const options = { '--directory': target, '--url': 'https://panel.example.com', '--mode': 'advanced', '--proxy': 'external', '--proxy-http-port': '18080' };
  const advanced = plan(options); prepare(options, advanced);
  assert.equal(advanced.caddy, false); assert.equal(advanced.bind, '127.0.0.1'); assert.equal(advanced.port, 18080);
  assert.equal(fs.existsSync(path.join(target, 'compose.https.yml')), false);
  const env = fs.readFileSync(path.join(target, '.env'), 'utf8');
  assert.match(env, /TYRAVEX_INSTALLATION_MODE='advanced'/); assert.match(env, /TYRAVEX_PROXY_MODE='external'/);
  assert.match(env, /PANEL_BACKUP_KEY='[A-Za-z0-9+/]{43}='/);
  for (const port of ['0', '65536', '1e3', '-1', '123.5']) assert.throws(() => plan({ ...options, '--directory': path.join(directory, 'other'), '--proxy-http-port': port }), /port/);
});
test('IPv6 development transport matches the URL without exposing the backend', t => {
  const { target } = fixture(t);
  const options = { '--directory': target, '--url': 'http://[::1]:18080' };
  const proposal = plan(options); prepare(options, proposal);
  assert.equal(proposal.bind, '::1');
  assert.match(fs.readFileSync(path.join(target, '.env'), 'utf8'), /TYRAVEX_HTTP_BIND='::1'/);
});
