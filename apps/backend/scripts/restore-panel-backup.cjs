const path = require('node:path');
const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
if (
  !args.includes('--offline') ||
  !args.includes('--apply') ||
  !value('--file') ||
  !value('--sha256') ||
  !value('--confirm-database') ||
  !process.env.PANEL_RESTORE_DATABASE_URL
) {
  process.stderr.write(
    'Usage: set PANEL_RESTORE_DATABASE_URL and PANEL_BACKUP_KEY, then run restore-panel-backup.cjs --offline --apply --file <archive> --sha256 <digest> --confirm-database <empty database name> [--assets-directory <new directory>]. Stop the panel first.\n',
  );
  process.exitCode = 1;
} else {
  const { restorePanelBackup } = require(
    path.join(
      __dirname,
      '../dist/src/modules/system-settings/backups/panel-backup.restore.js',
    ),
  );
  restorePanelBackup({
    file: value('--file'),
    sha256: value('--sha256'),
    databaseUrl: process.env.PANEL_RESTORE_DATABASE_URL,
    confirmDatabase: value('--confirm-database'),
    assetsDirectory: value('--assets-directory'),
  })
    .then((result) => process.stdout.write(JSON.stringify(result) + '\n'))
    .catch(() => {
      process.stderr.write(
        'Restore failed. Keep the panel offline; inspect the target database before switching to it. No credentials are logged.\n',
      );
      process.exitCode = 1;
    });
}
