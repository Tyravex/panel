# Plugin-aware reset validation — 2026-12-17

Source baseline: `5b86160` plus the local changes described here. This record is
not a production reset, migration, deployment or publication approval.

## Behavior

The Owner reviews one plan listing plugin registrations, data tables, retained
orphaned data, package files and any unrecognized schemas. Supported native
plugins are disabled and their own reviewed cleanup hooks run in the same
transaction as the core reset, after backup verification. Downloaded language
and theme packages are removed only after database commit.

The file-cleanup receipt is durable. A restart can finish package cleanup without
repeating the database reset. Cleanup is constrained to installer-owned package
directories under the unchanged private root, rejects symbolic links and keeps
unrelated siblings. Unknown schemas, unsupported native registrations/versions,
unsafe paths and unresolved lifecycle operations prevent destructive execution.

Retaining plugins now retains all required accounts and service dependencies,
including when a plugin is retained indirectly through a theme. An integration
test detected and fixed the previous Owner-only account pruning in this case.
Changes in retained plugin record counts do not invalidate the reviewed plan.

Existing `SystemTask` states and JSON receipts support the additional cleanup
stage; no new application migration is required.

## Results

| Check | Result |
| --- | --- |
| Full backend suite | 388 suites / 3,339 tests passed |
| Reset/startup unit subset (included above) | 4 suites / 31 tests passed |
| Isolated PostgreSQL/Redis reset integration | 17 tests passed |
| Reset UI and PL/EN resources | 12 tests passed |
| German translation comparison against current panel | 33 files passed |
| Backend and frontend type checks | Passed |
| Backend and frontend production builds | Passed |
| Changed production-file ESLint and reset UI/test ESLint | Passed |
| Native plugin source composition and whitespace checks | Passed |

Integration tests used real compiled Support Center, User Last Seen and Discord
Notifications lifecycle procedures, a downloaded language-package fixture and
real encrypted backups. They cover full/selective removal, retention, orphaned
schemas, backup failure, transactional rollback on unexpected owned objects,
post-commit file-cleanup interruption and startup recovery. The existing suite
also exercises password/MFA, stale/replayed plans, active operations, external
database clients and full-reset HTTP/setup behavior.

The disposable runner applied migrations only to its own PostgreSQL container,
used its own Redis and removed both containers and temporary data afterwards.
Filesystem tests used checked temporary roots, including a junction/symlink
rejection case. No existing panel database, agent or service was reset or updated.

PL/EN changes are part of the panel source. German additions are local canonical
plugin-source changes; no language-plugin archive, registry, version or release
was published in this task. Existing dependency/lint acceptance work from the
[pre-1.0.0 audit](pre-1.0.0-code-audit-2026-12-16.md), the frontend large-chunk
warning and the pg 8 queued-query deprecation remain separate follow-up work.

Local verification output is in ignored `local-data/reset-plugin-*` logs.
Implementation responsibilities are documented in the reset module's README.
