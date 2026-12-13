# Restore an existing panel backup into a new deployment

Recovery is a separate operator workflow. It never resets an existing database,
overwrites a deployment, creates another Owner, or switches the running panel.
The only supported destination is a newly generated managed PostgreSQL deployment
with fresh project names, credentials and volumes. External database URLs are
deliberately rejected by this CLI.

The source implementation is `PanelBackupStore` and `restorePanelBackup` under
`apps/backend/src/modules/system-settings/backups/`. The artifact is an encrypted
`.tvxbackup` with `TYRAVEXBK1` magic, AES-256-GCM authentication and an encrypted ZIP
containing `database.dump`, `manifest.json` and optional branding/artwork/plugin
assets. It does not contain the panel's original environment keys or a trustworthy
application release version. Use the same reviewed application/plugin version that
created the backup, or independently validate its migration compatibility.

## Operator prerequisites

- The original backup and its SHA-256 from the successful backup result.
- Original `PANEL_BACKUP_KEY`, `PANEL_SECURITY_KEY` and `SERVICE_ENVIRONMENT_KEY`.
  Losing encryption keys can make backup or stored credentials unrecoverable.
- A protected key file with those three literal values (or the original private
  `.env`; other fields, including its original database URL, are ignored).
- A new absolute deployment directory outside the source checkout, and a local
  Docker engine. Source/release backend images must contain the recovery entrypoint
  from this checkout and matching PostgreSQL tools. Existing unrelated test image
  tags are not rebuilt or replaced by this workflow.

Restrict the operator key file to mode 0600 on Unix or the operator's Windows ACL.
Keys are never accepted as command-line values or returned in readiness reports.
New JWT keys are generated intentionally; old sessions must not be revived.

## Plan and prepare files only

From the source checkout, review a plan first:

```sh
node scripts/installation/restore.cjs plan --directory /opt/tyravex-recovery-new --url https://panel.example.com --backup /secure/copy.tvxbackup --sha256 <original-sha256> --keys-file /secure/original-keys.env
```

Replace `plan` with `prepare` and add `--apply` to create the new protected
configuration. This copies only the encrypted artifact, preserves the three
original encryption keys and generates an isolated database name such as
`tyravex_restore_<random>`. It does not start Docker services or run SQL.

```sh
node scripts/installation/restore.cjs prepare --directory /opt/tyravex-recovery-new --url https://panel.example.com --backup /secure/copy.tvxbackup --sha256 <original-sha256> --keys-file /secure/original-keys.env --apply
```

Basic/advanced transport options match first installation. Use a separate public
origin or keep its proxy stopped until cutover is approved. The generated
`RECOVERY.json` contains the exact project/database identities and protected file
hashes. Configuration drift causes verification/apply to refuse the directory;
preserve it for diagnosis and prepare another new target instead.

Build the selected source images or obtain the selected reviewed release images
before verification. A source build can be run from the new deployment using its
exact generated project name (substitute it below):

```sh
docker compose --project-name <generated-project> --env-file .env -f compose.yml -f compose.managed.yml -f compose.source.yml -f compose.recovery.yml build backend frontend
```

For release images, omit `compose.source.yml` and use `pull backend frontend`.
These commands prepare images only. Do not start the panel or run migrations
before restoring: either would populate the required empty target. Avoid printing
`docker compose config`; its expanded output contains secrets. Use `config --quiet`.

## Authenticate the encrypted backup

```sh
node scripts/installation/restore.cjs verify --directory /opt/tyravex-recovery-new
```

Verification runs `PanelBackupStore.verify` in a read-only container with no
network, no database connection and a temporary private directory. It verifies
the pinned checksum and GCM authentication using the original backup key. It
does not prove PostgreSQL dump/application-version compatibility; the actual
restore validates the ZIP manifest, entries, paths and dump. Verification requires
an already present backend image and never silently pulls a different image.

## Explicitly apply to the confirmed new empty target

Use the exact project/database identities returned during preparation:

```sh
node scripts/installation/restore.cjs apply --directory /opt/tyravex-recovery-new --confirm-project <generated-project> --confirm-database <generated-database> --apply
```

Only the new managed PostgreSQL and Redis services start. The existing fresh
database check runs first. The dedicated recovery container then invokes the
existing `restorePanelBackup`, retaining its independent empty-database guard,
advisory lock, checksum/authentication checks, archive path/size restrictions and
transactional `pg_restore`. No `--clean`, database drop, reset or seed is used.

The restore revokes old sessions and authentication challenges, marks interrupted
tasks failed, clears their encrypted payloads and disables mail, alerts and backup
schedules. Assets, when present, are restored under the new volume's
`restored-assets` directory, which the prepared environment references explicitly.
Setup stays disabled so existing Owner accounts remain the restored accounts.

The backend, frontend and HTTPS proxy remain stopped after recovery. Audit the
restored settings, original keys, assets, Owner access, URL, plugin versions,
PostgreSQL/client compatibility and outbound integrations. Separately approve
normal migrations/startup and any DNS/proxy cutover. Node/service agents and their
workload files are separate systems; this panel backup is not a node data backup.

A failed restore retains the new deployment for private diagnosis. A failure
after the dump committed can leave a populated recovery database; retrying the
same target is intentionally refused. Prepare another new deployment instead of
clearing it. No existing deployment, database, container or volume is removed.
