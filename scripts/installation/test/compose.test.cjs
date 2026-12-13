const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { plan, prepare } = require('../install.cjs');
const { dockerEnvironment } = require('../docker-environment.cjs');
const { recoveryPlan, prepareRecovery } = require('../recovery-plan.cjs');
const { randomBytes, createHash } = require('node:crypto');

test('Docker Compose accepts managed, external and HTTPS installation plans without starting services', { skip: process.env.TYRAVEX_TEST_COMPOSE_ACTIVE !== '1' }, t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-compose-check-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const external = path.join(directory, 'external.env');
  fs.writeFileSync(external, 'DATABASE_URL=postgresql://test:test@db:5432/test\nREDIS_URL=redis://cache:6379\n', { mode: 0o600 });
  for (const [name, url, extra] of [
    ['managed', 'http://localhost:18080', {}],
    ['external', 'http://localhost:18081', { '--mode': 'advanced', '--external-env': external }],
    ['https', 'https://panel.example.com', {}],
    ['custom-proxy', 'https://panel.example.com', { '--mode': 'advanced', '--proxy': 'external', '--proxy-http-port': '18082' }],
    ['ipv6', 'http://[::1]:18083', {}],
  ]) {
    const options = { '--directory': path.join(directory, name), '--url': url, ...extra };
    const proposal = plan(options); prepare(options, proposal);
    const result = spawnSync('docker', ['compose', 'config', '--format', 'json'], { cwd: proposal.directory, encoding: 'utf8', env: dockerEnvironment() });
    assert.equal(result.status, 0, `Compose rejected the ${name} configuration`);
    const config = JSON.parse(result.stdout);
    assert.equal(!!config.services.postgres, name !== 'external');
    assert.equal(!!config.services.edge, name === 'https');
    assert.equal(config.services.backend.ports, undefined);
    assert.equal(config.services.frontend.ports[0].host_ip, name === 'ipv6' ? '::1' : '127.0.0.1');
    assert.equal(config.services.migrate.command.includes('seed'), false);
    if (config.services.postgres) assert.equal(Object.keys(config.services.frontend.networks).some(name => name in config.services.postgres.networks), false);
  }
});
test('Docker Compose recovery has isolated verify, managed target and no implicit recovery startup', { skip: process.env.TYRAVEX_TEST_COMPOSE_ACTIVE !== '1' }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-recovery-compose-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const keyFile = path.join(directory, 'keys.env');
  fs.writeFileSync(keyFile, `PANEL_BACKUP_KEY=${randomBytes(32).toString('base64')}\nPANEL_SECURITY_KEY=${randomBytes(32).toString('base64')}\nSERVICE_ENVIRONMENT_KEY=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
  const backup = Buffer.concat([Buffer.from('TYRAVEXBK1'), randomBytes(100)]), file = path.join(directory, 'input.tvxbackup');
  fs.writeFileSync(file, backup);
  const options = { '--directory': path.join(directory, 'deployment'), '--url': 'http://localhost:18084', '--keys-file': keyFile, '--backup': file, '--sha256': createHash('sha256').update(backup).digest('hex') };
  await prepareRecovery(options, await recoveryPlan(options));
  const result = spawnSync('docker', ['compose', '--profile', 'recovery', 'config', '--format', 'json'], { cwd: options['--directory'], encoding: 'utf8', env: dockerEnvironment() });
  assert.equal(result.status, 0, 'Compose rejected the recovery configuration');
  const config = JSON.parse(result.stdout);
  assert.equal(config.services['verify-backup'].network_mode, 'none');
  assert.deepEqual(config.services['restore-backup'].profiles, ['recovery']);
  assert.equal(config.services['restore-backup'].ports, undefined);
  assert.equal(config.services.backend.ports, undefined);
  assert.equal(config.services.backend.environment.TYRAVEX_SETUP_ENABLED, 'false');
  assert.match(config.services.postgres.environment.POSTGRES_DB, /^tyravex_restore_[a-f0-9]{12}$/);
  assert.equal(config.services['verify-backup'].read_only, true);
});
