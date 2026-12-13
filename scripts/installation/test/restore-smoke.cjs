const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { execute } = require('../restore.cjs');
const { dockerEnvironment } = require('../docker-environment.cjs');

/** Only called by the opt-in setup smoke test with its own fresh Compose stack. */
async function restoreSmoke({ root, directory, compose, url }) {
  if (process.env.TYRAVEX_TEST_SETUP_ACTIVE !== '1' || !path.basename(root).startsWith('tyravex-setup-smoke-')) throw new Error('Owned setup fixture required');
  const id = randomUUID();
  const created = compose(['exec', '-T', 'backend', 'node', '-e', `const {PanelBackupStore}=require('./dist/src/modules/system-settings/backups/panel-backup.store.js');new PanelBackupStore().create('${id}',true).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('OWNED_TEST_BACKUP_FAILED');process.exitCode=1;});`]);
  const backup = JSON.parse(created.trim().split(/\r?\n/).at(-1));
  assert.match(backup.sha256, /^[a-f0-9]{64}$/);
  const artifact = path.join(root, 'owned-panel-backup.tvxbackup');
  compose(['cp', `backend:/app/apps/backend/storage/panel-backups/${id}.tvxbackup`, artifact]);
  const target = path.join(root, 'recovery');
  let identity;
  const run = args => {
    const result = spawnSync('docker', ['compose', ...args], { cwd: target, encoding: 'utf8', env: dockerEnvironment(), windowsHide: true });
    if (result.status !== 0) throw new Error('Owned recovery assertion failed');
    return result.stdout.trim();
  };
  try {
    identity = await execute('prepare', {
      '--directory': target, '--url': url, '--backup': artifact,
      '--sha256': backup.sha256, '--keys-file': path.join(directory, '.env'),
      '--backend-image': 'tyravex-setup-backend-test:20261211',
      '--frontend-image': 'tyravex-setup-frontend-test:20261211', '--apply': true,
    });
    assert.match(identity.project, /^tyravex-recovery-[a-f0-9]{12}$/);
    assert.equal((await execute('verify', { '--directory': target })).phase, 'verified');
    const result = await execute('apply', { '--directory': target, '--apply': true,
      '--confirm-project': identity.project, '--confirm-database': identity.database });
    assert.equal(result.phase, 'restored');
    assert.equal(result.panelStarted, false);
    const query = sql => run(['exec', '-T', 'postgres', 'psql', '-U', 'tyravex', '-d', identity.database, '-Atc', sql]);
    assert.equal(query('SELECT count(*) FROM "User"'), '1');
    assert.equal(query('SELECT count(*) FROM "Session" WHERE "revokedAt" IS NULL'), '0');
    assert.equal(query('SELECT "onboarding"->>\'completed\' FROM "PanelInstallation" WHERE id=1'), 'true');
    const running = run(['ps', '--services', '--status', 'running']).split(/\r?\n/).sort();
    assert.deepEqual(running, ['postgres', 'redis']);
    await assert.rejects(execute('apply', { '--directory': target, '--apply': true,
      '--confirm-project': identity.project, '--confirm-database': identity.database }), /already been restored/);
    console.log('PASS: actual encrypted panel backup, offline authentication, restore into another empty database, preserved Owner/onboarding, revoked sessions and no panel startup');
  } finally {
    if (identity) {
      if (!/^tyravex-recovery-[a-f0-9]{12}$/.test(identity.project) || path.dirname(target) !== root) throw new Error('Unsafe recovery cleanup');
      run(['down', '--volumes', '--remove-orphans']);
    }
  }
}
module.exports = { restoreSmoke };
