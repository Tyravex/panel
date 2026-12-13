# Panel reset

Reset is available to an active **Owner** under **Settings → Maintenance → Reset panel**. It is intentionally separate from backup restoration and does not run when preparing a plan or applying a migration.

## Modes

- **Reset while keeping selected data:** restores system configuration defaults, disables public registration and SMTP configuration, clears sessions and resets installation preferences to English/UTC. Selected application data remains. The initiating Owner, its RBAC grants and MFA enrollment always remain. Other accounts can be removed only when retained data does not depend on them.
- **Full panel reset:** removes reviewed application records in one transaction and reopens first-run setup with a newly rotated installation code. It does not uninstall binaries or erase the host disk. Migration history, existing backup descriptors and files, encryption keys, connection configuration and technical reset receipts remain. Unreferenced artwork files in protected host directories are not erased.

The preview shows record counts, deletion scope, Owner-only retention and any dependencies added to the selection. For example, retaining services also retains accounts, infrastructure, Eggs and artwork. Functional plugins retain these dependencies conservatively because plugin data may contain references beyond database foreign keys.

## Deployment prerequisite

Apply migration `20261213010000_panel_reset` through the normal reviewed deployment procedure. It extends the existing `SystemTask` kind/status checks and adds a partial unique index allowing only one active reset. It does not rewrite user data or execute a reset. Before this migration is applied, the API returns `RESET_MIGRATION_REQUIRED`.

Both backend and frontend must use the updated source. Do not mix a new reset API with an old backend entry point: only the updated entry point performs the controlled shutdown and restart.

## Confirmation and execution

1. Prepare and review a plan valid for ten minutes. The API checks the Owner against current database membership, rather than relying solely on a cached token.
2. Enter the exact plan-specific phrase, current password and an MFA proof when the account has MFA enabled. MFA proofs are rate limited, replay protected and checked against the factor revision when accepting the operation.
3. The server atomically accepts a plan once. It returns an opaque progress receipt, storing only its hash. Never share that receipt. Neither passwords nor MFA codes are stored in the plan.
4. The HTTP response completes before the backend closes its agent transport, workers and normal Nest application. This does **not** stop service containers.
5. The offline executor requires exclusive database access. Stop other backend replicas and disconnect database tools first. It refuses to delete records while other database clients remain connected.
6. It creates and verifies an encrypted emergency backup in `<PANEL_BACKUP_DIRECTORY>/reset-safety`. This directory is outside regular manual/automatic retention. `PANEL_BACKUP_KEY` and a compatible `pg_dump` must be available. The archive is verified using SHA-256 and AES-GCM authentication before any deletion.
7. The executor checks the plan again, locks the reviewed tables and deletes records in foreign-key order inside one transaction. It uses no `CASCADE`, schema drops or user-provided SQL identifiers. A transaction failure rolls all application deletions back; the emergency archive remains.
8. The backend returns to normal login after a selective reset. A full reset rotates the protected setup code and starts the minimal setup module even when ordinary first-run opt-in was disabled. The new code is available only in the protected code file and current backend startup logs, never in the progress response.

During offline execution the normal API is unavailable. The browser waits through that transition and checks the durable receipt when the listener returns. Do not retry an uncertain accepted request. Interrupted `RESET_RUNNING` receipts are marked failed during startup and are never automatically executed again. A committed `RESET_DB_DONE` receipt can finish code rotation after a process interruption without rerunning the database reset.

After completing setup again, the installation marker closes setup as usual. Deleting the Owner alone never authorizes setup. A full-reset receipt is required to override stale initial Docker token material; old host-side copies of the initial code are not updated automatically.

## Blocking conditions

Removal is blocked when services have node assignments, an installation state other than `DRAFT`, domains, external databases or operation history. Historical agent commands also block removal. The panel currently has no verified end-to-end remote resource deletion contract; reset must not replace that contract by deleting local records. Keep services in a selective reset until those resources can be reconciled and removed through a reviewed lifecycle.

Installed plugins must be retained or uninstalled with data removal through their own lifecycle. Remaining plugin schemas block full reset. Unknown application tables and unresolvable dependency cycles also block reset.

Pending jobs, live tasks, uncertain agent commands, workspace operations and software recovery requirements must be reconciled first. Do not delete those records to bypass the checks.

## Backup scope and recovery

The emergency archive includes the panel database and the same branding, artwork and plugin assets as an ordinary panel backup. User avatar values are stored in the database. It **does not** back up agent service volumes, Minecraft worlds or external service databases. Existing service and panel backups remain separate.

Keep `PANEL_BACKUP_KEY`, `PANEL_SECURITY_KEY` and other deployment secrets protected; do not delete or regenerate them during a reset. Follow [restore.md](restore.md) to verify and restore an emergency archive to a separate empty database before considering a production rollback. A reset is not an in-place restore operation.

## Verification

The isolated database suite applies migrations to disposable PostgreSQL databases with disposable Redis, verifies actual encrypted archives, exercises both modes through a separate loopback HTTP backend, checks password/MFA protection and replay rejection, and proves rollback on backup/database failures. It does not reset an operator's running panel or existing services.

```powershell
pnpm --filter backend test:database:temporary --runTestsByPath src/modules/system-settings/reset/test/panel-reset.database.spec.ts
```
