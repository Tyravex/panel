# Plugin-aware panel reset

The reset plan is Owner-only and requires the existing password/MFA confirmation,
short-lived selection fingerprint, exclusive database access and verified encrypted
backup. Creating or reviewing a plan never removes data.

- `reset-plugins.ts` inventories installed plugins and known orphaned schemas.
  Cleanup delegates to host-reviewed native plugin lifecycle hooks. Unsupported
  versions, missing registrations/schemas, unknown namespaces and active lifecycle
  operations prevent removal. No marketplace-provided SQL is executed.
- `reset-catalog.ts` preserves the logical dependencies of every retained plugin,
  including plugins retained indirectly by appearance. `reset-inventory.ts` also
  preserves all dependent accounts, rather than only the initiating Owner.
- `reset-executor.ts` creates and verifies the backup before deleting anything.
  Native data cleanup and the core reset share one PostgreSQL transaction. Plugin
  cleanup uses its existing restrictive drops; unexpected objects abort the whole
  transaction. Runtime workers and agent transports have already shut down.
- `reset-plugin-files.ts` removes only installer-owned presentation packages after
  a committed `RESET_DB_DONE` receipt. Paths are pinned to the configured private
  root, checked for links and moved to a reset-specific quarantine. Neither the
  storage root nor unrelated siblings are recursively deleted.
- The committed receipt stores the remaining file-cleanup journal. Startup resumes
  this cleanup before first-run setup or normal workers start. Missing files are
  safe to retry after an interrupted cleanup or lost final acknowledgement. A
  changed root, unsafe path or inaccessible directory fails closed; the database
  reset is never replayed to fix a file-cleanup error.

Existing `SystemTask` states and JSON receipts support this flow; no new migration
is needed. Core program files and compiled plugin modules remain part of the panel
build. Reset does not delete remote service containers, worlds or external service
databases. Those resources still require a separately reviewed lifecycle operation.
