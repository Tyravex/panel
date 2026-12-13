const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomBytes, createCipheriv, createHash } = require('node:crypto');
const { recoveryPlan, prepareRecovery, loadRecovery } = require('../recovery-plan.cjs');
const { execute, parse } = require('../restore.cjs');
const { verifyArtifact, target, applyArtifact } = require('../../../deployment/docker/restore-panel.cjs');
async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-recovery-test-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.ok(resolved.startsWith(fs.realpathSync(os.tmpdir()) + path.sep) && path.basename(resolved).startsWith('tyravex-recovery-test-'));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  const backupKey = randomBytes(32).toString('base64'), securityKey = randomBytes(32).toString('base64'), serviceKey = randomBytes(32).toString('hex');
  const keysFile = path.join(root, 'original-keys.env');
  fs.writeFileSync(keysFile, `PANEL_BACKUP_KEY='${backupKey}'\nPANEL_SECURITY_KEY='${securityKey}'\nSERVICE_ENVIRONMENT_KEY='${serviceKey}'\nDATABASE_URL='postgresql://original-secret@application/production'\n`, { mode: 0o600 });
  const JSZip = require(require.resolve('jszip', { paths: [path.resolve(__dirname, '../../../apps/backend')] }));
  const zip = new JSZip(); zip.file('manifest.json', JSON.stringify({ format: 'tyravex.panel-backup.v1', assetsIncluded: false, assetFiles: 0 })); zip.file('database.dump', 'fixture dump, never executed');
  const magic = Buffer.from('TYRAVEXBK1'), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', Buffer.from(backupKey, 'base64'), iv);
  cipher.setAAD(magic);
  const encrypted = Buffer.concat([magic, iv, cipher.update(await zip.generateAsync({ type: 'nodebuffer' })), cipher.final(), cipher.getAuthTag()]);
  const backup = path.join(root, 'original.tvxbackup'); fs.writeFileSync(backup, encrypted, { mode: 0o600 });
  const options = { '--directory': path.join(root, 'new-deployment'), '--url': 'http://localhost:18080', '--keys-file': keysFile, '--backup': backup, '--sha256': createHash('sha256').update(encrypted).digest('hex') };
  return { root, options, backupKey, securityKey, serviceKey, encrypted };
}
test('recovery plan has no side effects or key/old database disclosure', async t => {
  const f = await fixture(t);
  const report = await execute('plan', f.options);
  assert.equal(report.readOnly, true); assert.equal(fs.existsSync(f.options['--directory']), false);
  for (const secret of [f.backupKey, f.securityKey, f.serviceKey, 'original-secret']) assert.equal(JSON.stringify(report).includes(secret), false);
  await assert.rejects(recoveryPlan({ ...f.options, '--external-env': f.options['--keys-file'] }), /managed/);
  await assert.rejects(recoveryPlan({ ...f.options, '--sha256': '0'.repeat(64) }), /CHECKSUM/);
});
test('preparation preserves original keys but creates new isolated database, fresh JWT and disabled setup', async t => {
  const f = await fixture(t);
  const candidate = await recoveryPlan(f.options), receipt = await prepareRecovery(f.options, candidate);
  const prepared = loadRecovery(f.options['--directory']);
  assert.equal(prepared.receipt.phase, 'prepared');
  const env = fs.readFileSync(path.join(prepared.directory, '.env'), 'utf8');
  assert.match(env, /TYRAVEX_SETUP_ENABLED='false'/); assert.match(env, /POSTGRES_DB='tyravex_restore_[a-f0-9]{12}'/);
  assert.ok(env.includes(f.securityKey)); assert.ok(env.includes(f.serviceKey)); assert.ok(env.includes(f.backupKey));
  assert.doesNotMatch(env, /original-secret|production|COMPOSE_PROFILES|TYRAVEX_SETUP_TOKEN_MATERIAL/);
  assert.equal(fs.existsSync(path.join(prepared.directory, 'setup-token')), false);
  assert.equal(JSON.stringify(receipt).includes(f.backupKey), false);
  assert.deepEqual(fs.readFileSync(path.join(prepared.directory, 'recovery-input/backup.tvxbackup')), f.encrypted);
});
test('changed configuration, backup bytes, unverified targets and wrong confirmations fail before restore', async t => {
  const f = await fixture(t); await prepareRecovery(f.options, await recoveryPlan(f.options));
  const calls = [];
  const run = args => { calls.push(args); return args[0] === 'context' ? JSON.stringify('unix:///var/run/docker.sock') : ''; };
  const opts = { '--directory': f.options['--directory'], '--apply': true };
  await assert.rejects(execute('apply', opts, run), /exact/); assert.equal(calls.length, 0);
  const prepared = loadRecovery(opts['--directory']);
  const confirms = { ...opts, '--confirm-project': prepared.receipt.project, '--confirm-database': prepared.receipt.database };
  await assert.rejects(execute('apply', confirms, run), /Authenticate/); assert.equal(calls.length, 0);
  fs.appendFileSync(path.join(opts['--directory'], '.env'), '\nCOMPOSE_PROJECT_NAME=existing-app\n');
  await assert.rejects(execute('verify', { '--directory': opts['--directory'] }, run), /configuration changed/); assert.equal(calls.length, 0);
});
test('verified explicit apply only starts fresh infrastructure, checks empty DB then delegates restore', async t => {
  const f = await fixture(t); await prepareRecovery(f.options, await recoveryPlan(f.options));
  const calls = [], run = args => { calls.push(args); return args[0] === 'context' ? JSON.stringify('unix:///var/run/docker.sock') : ''; };
  const options = { '--directory': f.options['--directory'] };
  const verified = await execute('verify', options, run); assert.equal(verified.phase, 'verified');
  assert.ok(calls.some(args => args.includes('verify-backup'))); assert.equal(calls.some(args => args.includes('up')), false);
  calls.length = 0;
  const restored = await execute('apply', { ...options, '--apply': true, '--confirm-project': verified.project, '--confirm-database': verified.database }, run);
  assert.equal(restored.panelStarted, false); assert.equal(restored.phase, 'restored');
  assert.deepEqual(calls.find(args => args.includes('up')), ['compose', 'up', '-d', '--wait', 'postgres', 'redis']);
  const fresh = calls.findIndex(args => args.includes('../../deployment/docker/check-fresh-database.cjs'));
  const restore = calls.findIndex(args => args.includes('restore-backup'));
  assert.ok(fresh > 0 && restore > fresh); assert.equal(calls.some(args => args.includes('frontend') || args.includes('backend') || args.includes('down')), false);
  await assert.rejects(execute('apply', options, run), /already been restored/);
});
test('actual PanelBackupStore authenticates operator artifact and rejects a wrong key without any database', async t => {
  const f = await fixture(t), old = process.env.PANEL_BACKUP_KEY;
  t.after(() => { if (old === undefined) delete process.env.PANEL_BACKUP_KEY; else process.env.PANEL_BACKUP_KEY = old; });
  process.env.PANEL_BACKUP_KEY = f.backupKey;
  const store = require('../../../apps/backend/dist/src/modules/system-settings/backups/panel-backup.store.js');
  const report = await verifyArtifact({ file: f.options['--backup'], sha256: f.options['--sha256'], store });
  assert.equal(report.verified, true); assert.equal(report.databaseAccessed, false);
  process.env.PANEL_BACKUP_KEY = randomBytes(32).toString('base64');
  await assert.rejects(verifyArtifact({ file: f.options['--backup'], sha256: f.options['--sha256'], store }));
});
test('container entry refuses original/application database before loading restore implementation', async () => {
  assert.throws(() => target({ DATABASE_URL: 'postgresql://original@db:5432/production' }), /RECOVERY_TARGET/);
  await assert.rejects(applyArtifact({ environment: { DATABASE_URL: 'postgresql://original@db:5432/production' }, restore: { restorePanelBackup: () => { throw new Error('must not execute'); } } }), /RECOVERY_TARGET/);
});
test('container entry delegates to the existing restore with exact target and asset directory', async () => {
  const database = 'tyravex_restore_' + 'a'.repeat(12), environment = { TYRAVEX_RESTORE_PROJECT: 'tyravex-recovery-' + 'b'.repeat(12), TYRAVEX_RESTORE_DATABASE: database, POSTGRES_DB: database, TYRAVEX_SETUP_ENABLED: 'false', TYRAVEX_RESTORE_SHA256: 'c'.repeat(64), DATABASE_URL: `postgresql://tyravex:private@postgres:5432/${database}` };
  let captured;
  await applyArtifact({ environment, restore: { restorePanelBackup: async options => { captured = options; return { restored: true }; } } });
  assert.equal(captured.confirmDatabase, database); assert.equal(captured.databaseUrl, environment.DATABASE_URL);
  assert.equal(captured.assetsDirectory, '/app/apps/backend/storage/restored-assets');
  assert.equal(captured.sha256, environment.TYRAVEX_RESTORE_SHA256);
  assert.deepEqual(Object.keys(captured).sort(), ['assetsDirectory', 'confirmDatabase', 'databaseUrl', 'file', 'sha256']);
});
test('staged ciphertext drift and empty-database refusal stop apply without a restore/reset', async t => {
  const f = await fixture(t); await prepareRecovery(f.options, await recoveryPlan(f.options));
  const calls = [], run = args => { calls.push(args); return args[0] === 'context' ? JSON.stringify('unix:///var/run/docker.sock') : ''; };
  const options = { '--directory': f.options['--directory'] };
  const verified = await execute('verify', options, run);
  const confirmations = { ...options, '--apply': true, '--confirm-project': verified.project, '--confirm-database': verified.database };
  calls.length = 0;
  await assert.rejects(execute('apply', confirmations, args => { const result = run(args); if (args.includes('../../deployment/docker/check-fresh-database.cjs')) throw new Error('not empty'); return result; }), /not empty/);
  assert.equal(calls.some(args => args.includes('restore-backup') || args.includes('down')), false);
  const input = path.join(options['--directory'], 'recovery-input/backup.tvxbackup');
  fs.chmodSync(input, 0o600); fs.appendFileSync(input, 'drift'); calls.length = 0;
  await assert.rejects(execute('apply', confirmations, run), /CHECKSUM/); assert.equal(calls.length, 0);
});
test('recovery CLI parses separate actions and never accepts new target credentials at apply', () => {
  assert.equal(parse(['verify', '--directory', path.resolve(os.tmpdir(), 'deployment')]).command, 'verify');
  assert.throws(() => parse(['apply', '--directory', path.resolve(os.tmpdir(), 'deployment'), '--external-env', 'application.env']), /prepared recovery/);
});
