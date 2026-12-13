const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { readiness } = require('./readiness.cjs');
const { dockerEnvironment } = require('./docker-environment.cjs');

const sourceRoot = path.resolve(__dirname, '../..');
function parse(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--directory', '--url', '--external-env', '--source', '--backend-image', '--frontend-image', '--mode', '--proxy', '--proxy-http-port', '--apply', '--prepare-only', '--check'].includes(key) || key in options)
      throw new Error('Unknown or duplicate installation option');
    options[key] = ['--apply', '--prepare-only', '--check'].includes(key) ? true : args[++i];
    if (!options[key] || (typeof options[key] === 'string' && options[key].startsWith('--'))) throw new Error('Missing option value');
  }
  return options;
}
function inside(parent, child) { const relative = path.relative(parent, child); return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative)); }
function plan(options) {
  if (!options['--directory'] || !path.isAbsolute(options['--directory'])) throw new Error('An absolute deployment directory is required');
  const directory = path.resolve(options['--directory']);
  const source = path.resolve(options['--source'] || sourceRoot);
  if (!fs.existsSync(path.join(source, 'deployment/docker/backend.Dockerfile'))) throw new Error('Invalid source checkout');
  if (inside(source, directory) || inside(sourceRoot, directory) || directory === path.parse(directory).root) throw new Error('Deploy outside the source checkout');
  // Refuse existing paths and symlink ancestors; no reinstall or overwrite mode is implied.
  for (let current = directory; current !== path.dirname(current); current = path.dirname(current)) {
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('Deployment paths cannot contain symlinks');
  }
  if (fs.existsSync(directory)) throw new Error('Deployment directory already exists; preserve it and use the update procedure');
  if (!fs.statSync(path.dirname(directory)).isDirectory()) throw new Error('Deployment parent directory must exist');
  const mode = options['--mode'] || 'basic';
  if (!['basic', 'advanced'].includes(mode)) throw new Error('Installation mode must be basic or advanced');
  if (mode === 'basic' && (options['--proxy'] || options['--proxy-http-port'] || options['--external-env'])) throw new Error('Proxy settings and external infrastructure require advanced mode');
  const proxy = options['--proxy'] || 'automatic';
  if (!['automatic', 'external'].includes(proxy)) throw new Error('Proxy mode must be automatic or external');
  const url = new URL(options['--url']);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      !['http:', 'https:'].includes(url.protocol) || (url.protocol === 'http:' && !local) ||
      (url.protocol === 'https:' && (local || url.port))) throw new Error('Use HTTPS with a public domain, or HTTP on localhost for development');
  if (url.protocol === 'https:' && !/^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/.test(url.hostname)) throw new Error('Invalid public domain');
  if (!!options['--backend-image'] !== !!options['--frontend-image']) throw new Error('Specify both release images or neither');
  for (const key of ['--backend-image', '--frontend-image']) if (options[key] && !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,250}$/.test(options[key])) throw new Error('Invalid image reference');
  if (options['--proxy-http-port'] && proxy !== 'external') throw new Error('A proxy transport port is only available for an external proxy');
  const port = options['--proxy-http-port'] ? Number(options['--proxy-http-port']) : local ? Number(url.port || 80) : 8080;
  if (!Number.isInteger(port) || port < 1 || port > 65535 || (options['--proxy-http-port'] && !/^[1-9]\d{0,4}$/.test(options['--proxy-http-port']))) throw new Error('Invalid loopback proxy transport port');
  if (local && options['--proxy-http-port'] && port !== Number(url.port || 80)) throw new Error('Loopback URL and proxy transport port must match');
  return { directory, source, url: url.origin, hostname: url.hostname, https: url.protocol === 'https:', mode, proxy,
    caddy: url.protocol === 'https:' && proxy === 'automatic', bind: url.hostname === '[::1]' ? '::1' : '127.0.0.1',
    port, external: !!options['--external-env'],
    build: !options['--backend-image'] };
}
function externalEnvironment(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16384) throw new Error('Unsafe external environment file');
  if (process.platform !== 'win32' && (stat.mode & 0o077)) throw new Error('External environment must be readable by its owner only');
  // The host installer needs only Node, not installed application dependencies.
  // Accept literal single-line URLs; never evaluate shell substitutions or dotenv interpolation.
  const parsed = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^(?:export\s+)?(DATABASE_URL|REDIS_URL)\s*=\s*(.*?)\s*$/.exec(line.trim());
    if (!match) continue;
    if (match[1] in parsed) throw new Error('Duplicate external environment field');
    let value = match[2];
    if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) value = value.slice(1, -1);
    parsed[match[1]] = value;
  }
  const result = {};
  for (const [key, protocols] of [['DATABASE_URL', ['postgres:', 'postgresql:']], ['REDIS_URL', ['redis:', 'rediss:']]]) {
    const value = parsed[key];
    if (!value || /['\r\n]/.test(value)) throw new Error(`Missing or unsafe ${key}`);
    const url = new URL(value);
    if (!protocols.includes(url.protocol) || !url.hostname || url.hash) throw new Error(`Invalid ${key}`);
    if (key === 'DATABASE_URL' && url.pathname.length < 2) throw new Error('Database name is required');
    result[key] = value;
  }
  return result;
}
function run(args, cwd) {
  const result = spawnSync('docker', args, { cwd, stdio: 'inherit', shell: false, env: dockerEnvironment(), windowsHide: true });
  if (result.error || result.status !== 0) throw new Error('Docker operation failed; deployment files were preserved');
}
function prepare(options, proposal, recovery = null, settings = {}) {
  const external = proposal.external ? (settings.environment || externalEnvironment(options['--external-env'])) : {};
  if (proposal.external) for (const [key, protocols] of [['DATABASE_URL', ['postgres:', 'postgresql:']], ['REDIS_URL', ['redis:', 'rediss:']]]) {
    const raw = external[key];
    if (typeof raw !== 'string' || /['\r\n\0]/.test(raw) || !protocols.includes(new URL(raw).protocol)) throw new Error('Invalid configured connection environment');
  }
  fs.mkdirSync(proposal.directory, { recursive: false, mode: 0o700 });
  const files = ['compose.yml', 'Caddyfile'];
  if (!proposal.external) files.push('compose.managed.yml');
  if (proposal.caddy) files.push('compose.https.yml');
  for (const name of files) fs.copyFileSync(path.join(sourceRoot, 'deployment/templates', name), path.join(proposal.directory, name), fs.constants.COPYFILE_EXCL);
  const compose = ['compose.yml', ...(!proposal.external ? ['compose.managed.yml'] : []), ...(proposal.caddy ? ['compose.https.yml'] : [])];
  if (proposal.build) {
    const source = JSON.stringify(proposal.source.replaceAll('\\', '/'));
    const body = `services:\n  backend:\n    build:\n      context: ${source}\n      dockerfile: deployment/docker/backend.Dockerfile\n  frontend:\n    build:\n      context: ${source}\n      dockerfile: deployment/docker/frontend.Dockerfile\n`;
    fs.writeFileSync(path.join(proposal.directory, 'compose.source.yml'), body, { flag: 'wx', mode: 0o600 });
    compose.push('compose.source.yml');
  }
  const secret = () => randomBytes(32).toString('hex');
  const postgresPassword = secret();
  const setupToken = secret();
  const project = recovery ? `tyravex-recovery-${randomBytes(6).toString('hex')}` : `tyravex-${randomBytes(6).toString('hex')}`;
  const database = recovery ? `tyravex_restore_${randomBytes(6).toString('hex')}` : 'tyravex';
  const env = {
    COMPOSE_PROJECT_NAME: project,
    COMPOSE_FILE: compose.join(path.delimiter),
    TYRAVEX_BACKEND_IMAGE: options['--backend-image'] || `${project}-backend:local`,
    TYRAVEX_FRONTEND_IMAGE: options['--frontend-image'] || `${project}-frontend:local`,
    TYRAVEX_HTTP_PORT: String(proposal.port), TYRAVEX_HTTP_BIND: proposal.bind, PANEL_HOST: proposal.hostname,
    TYRAVEX_INSTALLATION_MODE: proposal.mode, TYRAVEX_PROXY_MODE: proposal.proxy,
    NODE_ENV: proposal.https ? 'production' : 'development', PORT: '3000',
    PANEL_PUBLIC_URL: proposal.url, CORS_ORIGIN: proposal.url,
    DATABASE_URL: external.DATABASE_URL || `postgresql://tyravex:${postgresPassword}@postgres:5432/${database}`,
    REDIS_URL: external.REDIS_URL || 'redis://redis:6379',
    ...(!proposal.external ? { POSTGRES_PASSWORD: postgresPassword, POSTGRES_DB: database } : {}),
    JWT_SECRET: secret(), JWT_REFRESH_SECRET: secret(),
    SERVICE_ENVIRONMENT_KEY: secret(), PANEL_SECURITY_KEY: randomBytes(32).toString('base64'),
    PANEL_BACKUP_KEY: randomBytes(32).toString('base64'),
    PANEL_BACKUP_DIRECTORY: '/app/apps/backend/storage/panel-backups',
    PANEL_BRANDING_DIRECTORY: '/app/apps/backend/storage/branding', ARTWORK_DIRECTORY: '/app/apps/backend/storage/artwork',
    TYRAVEX_SETUP_ENABLED: 'true', TYRAVEX_SETUP_TOKEN_MATERIAL: setupToken,
    TYRAVEX_SETUP_TOKEN_FILE: '/app/apps/backend/storage/.installation-token',
    TYRAVEX_DATA_DIRECTORY: '/app/apps/backend/storage',
    ...(recovery ? { ...recovery.keys, TYRAVEX_SETUP_ENABLED: 'false', TYRAVEX_RESTORE_SHA256: recovery.sha256,
      TYRAVEX_RESTORE_DATABASE: database, TYRAVEX_RESTORE_PROJECT: project,
      PANEL_BRANDING_DIRECTORY: '/app/apps/backend/storage/restored-assets/branding',
      ARTWORK_DIRECTORY: '/app/apps/backend/storage/restored-assets/artwork',
      TYRAVEX_PLUGIN_STORAGE_DIR: '/app/apps/backend/storage/restored-assets/plugins' } : {}),
  };
  if (recovery) { delete env.TYRAVEX_SETUP_TOKEN_MATERIAL; delete env.TYRAVEX_SETUP_TOKEN_FILE; }
  fs.writeFileSync(path.join(proposal.directory, '.env'), Object.entries(env).map(([key, value]) => `${key}='${value}'`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  // The active first-run backend logs the code; keep it out of argv, URLs and browser storage.
  if (!recovery) fs.writeFileSync(path.join(proposal.directory, 'setup-token'), setupToken + '\n', { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(proposal.directory, 'INSTALLATION.txt'), recovery ? 'Recovery deployment only. Setup is disabled. Verify and explicitly apply through the recovery CLI; do not start the panel before operator review.\n' : `Tyravex deployment\nURL: ${proposal.url}/setup\nRead setup-token privately on this host.\nBack up .env, panel-data and PostgreSQL together.\nNo seed or default user/password is used.\n`, { flag: 'wx', mode: 0o600 });
  return { project, database };
}
async function main(args) {
  const options = parse(args);
  const proposal = plan(options);
  console.log(JSON.stringify({ directory: proposal.directory, url: proposal.url, mode: proposal.mode, proxy: proposal.proxy, database: proposal.external ? 'external' : 'managed',
    actions: ['Generate protected configuration and installation code', proposal.build ? 'Build panel images from local sources' : 'Pull selected panel release images',
      'Apply bundled database migrations in the selected database', 'Start minimal first-run setup, then the panel'],
    apply: !!options['--apply'], prepareOnly: !!options['--prepare-only'] }, null, 2));
  if (options['--check'] && options['--apply']) throw new Error('--check and --apply are mutually exclusive');
  const report = await readiness(proposal);
  console.log(JSON.stringify({ readiness: report }, null, 2));
  if (!options['--apply']) { console.log('Read-only plan. --apply is required to create files or start the deployment.'); if (options['--check'] && !report.ready) process.exitCode = 1; return; }
  if (!options['--prepare-only'] && !report.ready) throw new Error('Host readiness checks failed; no deployment files were created');
  if (!options['--prepare-only']) run(['compose', 'version'], proposal.source);
  prepare(options, proposal);
  if (options['--prepare-only']) { console.log('Configuration prepared. No Docker processes or migrations started.'); return; }
  run(['compose', 'config', '--quiet'], proposal.directory);
  run(proposal.build ? ['compose', 'build', 'backend', 'frontend'] : ['compose', 'pull'], proposal.directory);
  if (!proposal.external) run(['compose', 'up', '-d', '--wait', 'postgres', 'redis'], proposal.directory);
  run(['compose', 'run', '--rm', '--no-deps', 'migrate', 'node', '../../deployment/docker/check-fresh-database.cjs'], proposal.directory);
  run(['compose', 'up', '-d'], proposal.directory);
  console.log(`Open ${proposal.url}/setup. Read setup-token on the host, or use docker compose logs backend in the deployment directory.`);
}
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+|rediss?:\/\/\S+/g, '[redacted]') : 'Installation failed'); process.exitCode = 1; });
module.exports = { parse, plan, prepare, externalEnvironment };
