const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const source = path.resolve(__dirname, '../../apps/backend/dist/src/modules/system-settings/backups');
const file = '/recovery/backup.tvxbackup';
function target(environment = process.env) {
  const database = environment.TYRAVEX_RESTORE_DATABASE;
  const url = new URL(environment.DATABASE_URL);
  if (!/^tyravex_restore_[a-f0-9]{12}$/.test(database || '') || !/^tyravex-recovery-[a-f0-9]{12}$/.test(environment.TYRAVEX_RESTORE_PROJECT || '') || url.hostname !== 'postgres' || url.protocol !== 'postgresql:' || url.port !== '5432' || url.username !== 'tyravex' || decodeURIComponent(url.pathname.slice(1)) !== database || environment.POSTGRES_DB !== database || environment.TYRAVEX_SETUP_ENABLED !== 'false' || !/^[a-f0-9]{64}$/.test(environment.TYRAVEX_RESTORE_SHA256 || '')) throw new Error('RECOVERY_TARGET_REQUIRED');
  return database;
}
async function verifyArtifact(options = {}) {
  const { PanelBackupStore } = options.store || require(path.join(source, 'panel-backup.store.js'));
  const original = process.env.PANEL_BACKUP_DIRECTORY;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-recovery-verify-'));
  try {
    process.env.PANEL_BACKUP_DIRECTORY = directory;
    const id = randomUUID();
    fs.copyFileSync(options.file || file, path.join(directory, `${id}.tvxbackup`), fs.constants.COPYFILE_EXCL);
    const store = new PanelBackupStore();
    const result = await store.verify(id, options.sha256 || process.env.TYRAVEX_RESTORE_SHA256);
    return { verified: result.verified, bytes: result.bytes, format: 'TYRAVEXBK1', databaseAccessed: false };
  } finally {
    if (original === undefined) delete process.env.PANEL_BACKUP_DIRECTORY; else process.env.PANEL_BACKUP_DIRECTORY = original;
    const resolved = fs.realpathSync(directory);
    if (!resolved.startsWith(fs.realpathSync(os.tmpdir()) + path.sep) || !path.basename(resolved).startsWith('tyravex-recovery-verify-')) throw new Error('RECOVERY_TEMPORARY_PATH_INVALID');
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}
async function applyArtifact(options = {}) {
  const environment = options.environment || process.env;
  const database = target(environment);
  const { restorePanelBackup } = options.restore || require(path.join(source, 'panel-backup.restore.js'));
  return restorePanelBackup({ file: options.file || file, sha256: environment.TYRAVEX_RESTORE_SHA256,
    databaseUrl: environment.DATABASE_URL, confirmDatabase: database,
    assetsDirectory: '/app/apps/backend/storage/restored-assets' });
}
if (require.main === module) {
  const command = process.argv[2];
  const action = command === 'verify' ? verifyArtifact : command === 'apply' ? applyArtifact : null;
  if (!action) { console.error('RECOVERY_ACTION_REQUIRED'); process.exitCode = 1; }
  else action().then(result => console.log(JSON.stringify(result))).catch(() => { console.error('RECOVERY_FAILED: backup, key, format, database emptiness, or target validation failed; keep the deployment stopped and inspect privately.'); process.exitCode = 1; });
}
module.exports = { target, verifyArtifact, applyArtifact };
