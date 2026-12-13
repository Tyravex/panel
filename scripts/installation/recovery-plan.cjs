const fs = require('node:fs');
const path = require('node:path');
const { plan, prepare } = require('./install.cjs');
const { noLinks, privateEnvironment, rawHash, hashBackup } = require('./protected-files.cjs');
const keyNames = ['PANEL_BACKUP_KEY', 'PANEL_SECURITY_KEY', 'SERVICE_ENVIRONMENT_KEY'];
function keys(file) {
  const result = privateEnvironment(file, keyNames);
  for (const name of ['PANEL_BACKUP_KEY', 'PANEL_SECURITY_KEY']) if (typeof result[name] !== 'string' || Buffer.from(result[name], 'base64').length !== 32 || Buffer.from(result[name], 'base64').toString('base64') !== result[name]) throw new Error(`Original ${name} is required`);
  if (!/^[a-fA-F0-9]{64}$/.test(result.SERVICE_ENVIRONMENT_KEY || '')) throw new Error('Original SERVICE_ENVIRONMENT_KEY is required');
  return result;
}
async function recoveryPlan(options) {
  if (options['--external-env']) throw new Error('Recovery requires a new managed deployment; external targets are not accepted');
  if (!/^[a-f0-9]{64}$/.test(options['--sha256'] || '')) throw new Error('The original backup SHA-256 is required');
  const proposal = plan(options);
  const operatorKeys = keys(options['--keys-file']);
  const backup = noLinks(options['--backup']);
  if (await hashBackup(backup) !== options['--sha256']) throw new Error('BACKUP_CHECKSUM_FAILED');
  const handle = fs.openSync(backup, 'r');
  try { const magic = Buffer.alloc(10); fs.readSync(handle, magic, 0, 10, 0); if (magic.toString() !== 'TYRAVEXBK1') throw new Error('INVALID_BACKUP_FILE'); } finally { fs.closeSync(handle); }
  return { proposal, operatorKeys, backup, sha256: options['--sha256'] };
}
async function prepareRecovery(options, candidate) {
  const { proposal, operatorKeys, backup, sha256 } = candidate;
  const identity = prepare(options, proposal, { keys: operatorKeys, sha256 });
  const directory = proposal.directory;
  fs.mkdirSync(path.join(directory, 'recovery-input'), { mode: 0o700 });
  const stagedBackup = path.join(directory, 'recovery-input/backup.tvxbackup');
  fs.copyFileSync(backup, stagedBackup, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(stagedBackup, 0o444); // Ciphertext inside a private directory; readable by the image's unprivileged user.
  if (await hashBackup(stagedBackup) !== sha256) throw new Error('BACKUP_CHANGED_DURING_PREPARATION');
  fs.copyFileSync(path.resolve(__dirname, '../../deployment/templates/compose.recovery.yml'), path.join(directory, 'compose.recovery.yml'), fs.constants.COPYFILE_EXCL);
  // The protected environment was just created by this invocation, never an existing deployment.
  const environment = path.join(directory, '.env');
  const text = fs.readFileSync(environment, 'utf8').replace(/^(COMPOSE_FILE='[^']*)'/m, `$1${path.delimiter}compose.recovery.yml'`);
  fs.writeFileSync(environment, text, { mode: 0o600 });
  const files = fs.readdirSync(directory).filter(name => /^compose\..*\.yml$|^compose\.yml$|^Caddyfile$|^\.env$/.test(name)).map(name => ({ path: name, sha256: rawHash(path.join(directory, name)) }));
  const receipt = { schemaVersion: 1, purpose: 'new-managed-panel-recovery', ...identity, backupSha256: sha256, backupBytes: fs.statSync(stagedBackup).size, source: proposal.source, url: proposal.url, build: proposal.build, phase: 'prepared', files };
  fs.writeFileSync(path.join(directory, 'RECOVERY.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  return receipt;
}
function loadRecovery(directory) {
  const root = noLinks(directory);
  const receipt = JSON.parse(fs.readFileSync(noLinks(path.join(root, 'RECOVERY.json')), 'utf8'));
  if (receipt.schemaVersion !== 1 || receipt.purpose !== 'new-managed-panel-recovery' || !/^tyravex-recovery-[a-f0-9]{12}$/.test(receipt.project) || !/^tyravex_restore_[a-f0-9]{12}$/.test(receipt.database) || !['prepared', 'verified', 'restored'].includes(receipt.phase) || !Array.isArray(receipt.files)) throw new Error('A prepared new recovery deployment is required');
  if (!receipt.files.some(f => f.path === '.env') || !receipt.files.some(f => f.path === 'compose.recovery.yml')) throw new Error('Incomplete protected recovery configuration');
  for (const file of receipt.files) {
    if (!/^(?:\.env|Caddyfile|compose(?:\.(?:managed|https|source|recovery))?\.yml)$/.test(file.path) || rawHash(path.join(root, file.path)) !== file.sha256) throw new Error('Recovery configuration changed; preserve it and prepare another new deployment');
  }
  const env = privateEnvironment(path.join(root, '.env'), ['DATABASE_URL', 'COMPOSE_PROJECT_NAME', 'TYRAVEX_SETUP_ENABLED', 'POSTGRES_DB', 'TYRAVEX_RESTORE_PROJECT', 'TYRAVEX_RESTORE_DATABASE', 'TYRAVEX_RESTORE_SHA256', 'TYRAVEX_BACKEND_IMAGE']);
  const url = new URL(env.DATABASE_URL);
  if (url.protocol !== 'postgresql:' || url.hostname !== 'postgres' || url.port !== '5432' || url.username !== 'tyravex' || decodeURIComponent(url.pathname.slice(1)) !== receipt.database || env.POSTGRES_DB !== receipt.database || env.COMPOSE_PROJECT_NAME !== receipt.project || env.TYRAVEX_RESTORE_PROJECT !== receipt.project || env.TYRAVEX_RESTORE_DATABASE !== receipt.database || env.TYRAVEX_RESTORE_SHA256 !== receipt.backupSha256 || env.TYRAVEX_SETUP_ENABLED !== 'false') throw new Error('Recovery target is not the prepared managed database');
  return { directory: root, receipt, image: env.TYRAVEX_BACKEND_IMAGE };
}
module.exports = { keys, recoveryPlan, prepareRecovery, loadRecovery };
