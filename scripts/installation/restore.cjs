const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parse: installationOptions } = require('./install.cjs');
const { recoveryPlan, prepareRecovery, loadRecovery } = require('./recovery-plan.cjs');
const { hashBackup } = require('./protected-files.cjs');
const { dockerEnvironment } = require('./docker-environment.cjs');
function parse(args) {
  const [command = 'plan', ...flags] = args;
  if (!['plan', 'prepare', 'verify', 'apply'].includes(command)) throw new Error('Expected plan, prepare, verify or apply');
  const special = {}, remaining = [];
  for (let i = 0; i < flags.length; i++) {
    if (['--backup', '--sha256', '--keys-file', '--confirm-database', '--confirm-project'].includes(flags[i])) {
      const key = flags[i];
      if (key in special || !flags[i + 1] || flags[i + 1].startsWith('--')) throw new Error('Missing or duplicate recovery option');
      special[key] = flags[++i];
    } else { remaining.push(flags[i]); if (!['--apply', '--prepare-only', '--check'].includes(flags[i]) && flags[i + 1]) remaining.push(flags[++i]); }
  }
  const options = { ...installationOptions(remaining), ...special };
  if (options['--prepare-only'] || options['--check']) throw new Error('Use recovery plan, prepare, verify and apply as separate actions');
  if (['verify', 'apply'].includes(command) && Object.keys(options).some(key => !['--directory', '--apply', '--confirm-database', '--confirm-project'].includes(key))) throw new Error('Use only the prepared recovery directory for verification/apply');
  if (!path.isAbsolute(options['--directory'] || '')) throw new Error('An absolute recovery deployment directory is required');
  return { command, options };
}
function docker(args, cwd) {
  const result = spawnSync('docker', args, { cwd, encoding: 'utf8', timeout: 15 * 60000, maxBuffer: 1024 * 1024, windowsHide: true, shell: false, env: dockerEnvironment() });
  if (result.status !== 0 || result.error) throw new Error('Recovery Docker operation failed; no panel services were started. Keep the new recovery deployment for private diagnosis');
  return result.stdout.trim();
}
async function execute(command, options, run = docker) {
  if (['plan', 'prepare'].includes(command)) {
    const candidate = await recoveryPlan(options);
    const report = { directory: candidate.proposal.directory, origin: candidate.proposal.url, backupSha256: candidate.sha256,
      target: 'new isolated managed PostgreSQL database and new volumes', keyNamesRequired: ['PANEL_BACKUP_KEY', 'PANEL_SECURITY_KEY', 'SERVICE_ENVIRONMENT_KEY'],
      actions: ['Prepare protected files only', 'Build/select matching backend image separately', 'Authenticate encrypted backup without network or database access', 'Explicitly restore only into the confirmed new empty database', 'Leave panel stopped for operator review'], panelStarted: false };
    if (command === 'plan' || !options['--apply']) return { ...report, readOnly: true };
    const receipt = await prepareRecovery(options, candidate);
    return { ...report, prepared: true, project: receipt.project, database: receipt.database };
  }
  const { directory, receipt, image } = loadRecovery(options['--directory']);
  if (receipt.phase === 'restored') throw new Error('This recovery target has already been restored; prepare another new deployment instead');
  if (command === 'apply' && (!options['--apply'] || options['--confirm-project'] !== receipt.project || options['--confirm-database'] !== receipt.database)) throw new Error('Explicit --apply and exact --confirm-project/--confirm-database are required');
  if (command === 'apply' && receipt.phase !== 'verified') throw new Error('Authenticate the prepared backup before applying recovery');
  if (await hashBackup(path.join(directory, 'recovery-input/backup.tvxbackup')) !== receipt.backupSha256) throw new Error('BACKUP_CHECKSUM_FAILED');
  const endpoint = JSON.parse(run(['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], directory));
  if (typeof endpoint !== 'string' || !/^(unix|npipe):\/\//.test(endpoint) || (process.env.DOCKER_HOST && !/^(unix|npipe):\/\//.test(process.env.DOCKER_HOST))) throw new Error('Recovery requires a local Docker engine');
  run(['compose', 'config', '--quiet'], directory);
  run(['image', 'inspect', image, '--format', '{{.Id}}'], directory);
  if (command === 'verify') {
    run(['compose', '--profile', 'recovery', 'run', '--rm', '--no-deps', '--pull', 'never', 'verify-backup'], directory);
    receipt.phase = 'verified';
  } else {
    run(['compose', 'up', '-d', '--wait', 'postgres', 'redis'], directory);
    run(['compose', 'run', '--rm', '--no-deps', '--pull', 'never', 'migrate', 'node', '../../deployment/docker/check-fresh-database.cjs'], directory);
    run(['compose', '--profile', 'recovery', 'run', '--rm', '--no-deps', '--pull', 'never', 'restore-backup'], directory);
    receipt.phase = 'restored';
  }
  fs.writeFileSync(path.join(directory, 'RECOVERY.json'), JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600 });
  return { phase: receipt.phase, project: receipt.project, database: receipt.database, panelStarted: false,
    next: receipt.phase === 'restored' ? 'Privately audit restored configuration, keys, assets, URL, disabled outbound tasks, migration compatibility and Owner access before separately starting the panel' : 'Review the recovery target and provide both exact confirmations to apply' };
}
if (require.main === module) {
  Promise.resolve().then(() => { const { command, options } = parse(process.argv.slice(2)); return execute(command, options); }).then(result => console.log(JSON.stringify(result, null, 2))).catch(() => { console.error('Recovery did not complete. Check the backup checksum, original protected keys, prepared target and confirmation arguments privately; no automatic panel start or database reset is performed.'); process.exitCode = 1; });
}
module.exports = { parse, execute };
