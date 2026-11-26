# System settings and account security

Configure features in **Admin → Settings → System**, **Security** and **Maintenance**.
All optional features start disabled. A configuration save requires the current password, explicit permissions and the current configuration version. Review changes before confirming; history can be loaded into a draft. Export/import excludes secrets and supports selected fields.

## Server prerequisites

Set secrets in the backend environment or your secret manager. Never send them in chat or commit them:

- `PANEL_SECURITY_KEY`: a separate cryptographically random 32-byte key encoded as canonical base64. Encrypts pending mail payloads and authenticator secrets. Back up this key separately; losing it prevents decrypting enrolled 2FA secrets.
- `PANEL_BACKUP_KEY`: a different random 32-byte base64 key for backup archives. Keep it outside the backup directory and preserve old keys when rotating.
- `PANEL_PUBLIC_URL`: the browser-facing HTTPS origin. Development permits HTTP only for localhost/127.0.0.1. Recovery links use this configured origin, never the request Host header.
- `SMTP_PASSWORD` and `SMTP_AUTH_HOST`: required when SMTP uses a username. The host must exactly match the SMTP host selected in settings. STARTTLS or implicit TLS and certificate verification are mandatory.
- `PANEL_BACKUP_DIRECTORY`: private persistent storage; default `local-data/panel-backups` under the backend working directory. Restrict Windows ACLs or Unix ownership to the backend service account. Never expose this directory via HTTP.
- `PANEL_BACKUP_MAX_BYTES`: total input limit (default 512 MiB, maximum 2 GiB).
- `PANEL_PG_DUMP_PATH` / `PANEL_PG_RESTORE_PATH`: optional PostgreSQL client executable paths. Use tools compatible with your database version. If tools are absent, local Docker is supported only when a unique matching published PostgreSQL container can be verified; `PANEL_POSTGRES_CONTAINER` can disambiguate it. Remote Docker contexts are refused.

SMTP is initially unconfigured. Delivery jobs are durable, encrypted and bounded; recovery requests do not disclose whether an email belongs to an account. Run a test to your own account after configuration. Email links expire and are single-use. An enrolled 2FA account also needs an authenticator or recovery code to reset its password.

## Maintenance and 2FA

Maintenance offers a banner, read-only and restricted modes. Blocking modes require an end time and expire automatically. Owner and the explicit bypass permission retain access. Running service processes, agent callbacks and already claimed schedule runs continue. New installations, automatic Egg updates and new schedule runs can be paused independently.

2FA enrollment is disabled by default. Enable enrollment, configure your own account in **Profile → Security**, and save recovery codes before requiring it from administrators. The grace period starts once when enforcement is enabled; unrelated changes do not restart it. Disabling enrollment never bypasses existing 2FA. Recovery codes are stored as hashes and each can be used once.

## Backups and restore

Archives contain the PostgreSQL custom dump and optionally branding, artwork and plugin storage. They do not include service files, `.env` or encryption keys. Service backups remain independent. Archives use AES-256-GCM and SHA-256. The UI integrity check verifies the checksum and authentication tag; it does not restore or modify the database. Scheduled backups run once per UTC day at the configured hour. Retention removes old archive files only after a successful new backup and keeps task history.

Restoring is an offline administrator action. Test on a disposable database first:

1. Stop the panel and workers. Keep the existing database and asset directories intact.
2. Build the backend. Create a **new empty** PostgreSQL database. Never use the current panel database as a restore target.
3. Set `PANEL_RESTORE_DATABASE_URL` to the new database and `PANEL_BACKUP_KEY` to the archive's key in the environment. Do not put credentials in command arguments or logs.
4. From `apps/backend`, run:

   ```text
   node scripts/restore-panel-backup.cjs --offline --apply --file <archive.tvxbackup> --sha256 <saved checksum> --confirm-database <new_database_name> --assets-directory <new_private_directory>
   ```

5. Verify the result. The tool authenticates the archive, rejects unsafe entries, restores only into an empty database and extracts assets only to a new directory. Restored sessions and challenges are revoked; pending system tasks are failed and mail, backup scheduling and alerts are disabled. Configuration history remains available. If any step fails, keep the panel offline and discard only this new restore target after inspection.
6. Preserve the matching `PANEL_SECURITY_KEY` and all existing service/agent encryption credentials. Inspect restored plugins before use. Configure the asset subdirectories (`branding`, `artwork`, `plugins`) explicitly, point the panel to the restored database, apply any newer migrations and start it. Sign in again and re-enable optional operations deliberately.

An integrity check alone is not a recovery drill. The isolated integration suite performs an actual restore into a fresh database and checks session revocation.

## Backup limits and storage

Manual archives default to a separate limit of **5**. Automatic archives keep the existing `retentionCount` setting (default **7**). Both limits support 1–1000 copies and are editable under **System → Panel backups → Edit**. A successful manual backup rotates only manual archives; a successful automatic backup rotates only automatic archives. Lowering a count takes effect after the next successful backup of that type. Existing scheduled archives are recognized by their daily schedule key. No archive is removed to make a failed backup succeed.

The optional storage quota covers all panel archive files and temporary archive files in the backup directory. It is separate from the per-archive input limit in `PANEL_BACKUP_MAX_BYTES`. The quota is checked before starting and while streaming encrypted output. Exceeding it fails the new backup and removes its temporary file; existing archives remain. The panel shows manual/automatic counts and used storage. Increase the quota when needed; count rotation requires enough space to complete a new backup first.

## Session and email policies

Security settings separate login protection, session limits, MFA and account verification. Absolute lifetime defaults to 168 hours and can be set to 1–720 hours. It is enforced independently of inactivity and on HTTP/refresh, activity and notification connections. Reducing lifetime permanently shortens existing session expiries; increasing it never revives an expired session. The optional concurrent-session cap is 1–100. Each new login atomically revokes the oldest sessions as needed and disconnects their notification sockets. Lowering the count applies at the next login.

Verified email before a first installation is optional and disabled by default. Enabling it requires ready SMTP, the security key and a configured public panel URL. The policy checks the service owner's email, including installations requested by an administrator. Installation readiness explains the blocker; the queue enforces the same rule. Existing successfully installed services are not blocked. Turn the policy off before disabling mail.

## Alerts, operation history and resource presets

Administrator alerts add free backend-disk space, agent TLS certificate expiry/invalidity, SMTP delivery failures and backup storage usage. Configure thresholds under **Notifications**. Disk and certificate alerts are deduplicated per UTC day; SMTP failures use their delivery task identifier. An unset certificate path or unsupported disk metrics does not create a fabricated metric. Backup storage warnings require a storage quota. Alerts remain disabled until explicitly enabled.

**System → System operation history** controls retention of terminal task results independently from audit retention. The default `0` disables cleanup; supported windows are 7–3650 days. At most 500 old rows are removed per hour. Active work and descriptors for live backup archives remain available; cleanup never deletes an archive file or an audit entry.

**System → Service resource presets** stores up to 50 named RAM/CPU/disk combinations. Administrators can choose one in service creation or editing; selection only changes the draft, and saving remains subject to the existing service permissions and validation. Presets do not reserve node capacity, resize existing services automatically or create billing products. Future billing plans can build on the shared resource contract.

These settings extend the existing versioned JSON configuration. Older stored configurations and exports gain additive defaults when read/imported; unknown keys and invalid API writes remain rejected. Apply `20261126050000_system_configuration_limits` before saving the new operation-history/resource sections. It extends the allowed section names and adds a history lookup index; it does not rewrite existing settings or enable features.
