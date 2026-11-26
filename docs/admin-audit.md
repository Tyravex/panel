# Administrative audit journal

The admin audit page is composed from `features/admin-audit`; shared contracts
and the action catalog belong to `packages/types/src/audit`. The backend owns
query validation, export, presentation and retention under `modules/audit`.

## Access and browsing

`GET /admin/audit` and `GET /admin/audit/export` require `audit:read`.
Browsing does not require permissions to manage the referenced resources. Object
links are displayed only when the account can access the corresponding route.

Filters include actor username or ID, module, action, object name or ID, and an
inclusive start / exclusive end timestamp. Historical dotted plugin actions are
accepted and matched together with their canonical action. Unknown actions remain
visible with their original code. Page sizes are restricted to 20, 50 and 100;
ordering is stable by timestamp and ID. Browser filters are stored in the URL.
The date form uses the browser timezone and converts boundaries to UTC, including
daylight-saving transitions. CSV timestamps are explicitly UTC.

CSV exports apply the same filters, include a UTF-8 BOM, escape quoted fields and
neutralize spreadsheet formulas. They contain at most 10,000 records. Larger
results are rejected rather than silently truncated. Credentials and raw metadata
are not exported. No audit edit or individual deletion endpoint is provided.

## Migration and historical context

`20261126010000_audit_presentation` adds nullable actor/target snapshots and a
singleton `AuditSettings` table. An insert trigger captures names in the same
transaction as each existing producer, including plugin and raw SQL writers.
Deleted targets use the producer's recorded name when available. Egg and artwork
deletion producers preserve the name before deletion. The actor ID snapshot
survives the nullable user foreign key being cleared.

The migration does not rewrite old history or fabricate missing names or outcomes.
An entry with no known actor remains unknown; it is not automatically called a
system action. Event colors describe the operation, not a success/failure result.
Before/after comparisons appear only when both snapshots were recorded.

The trigger masks credential fields recursively before insertion. Read-time
redaction additionally protects older rows, bounds displayed metadata and masks
credential-bearing URLs and bearer values. Audit producers should still record
only safe summaries, never request bodies, file contents or credential values.

## Retention

`GET /admin/audit/retention` requires both `audit:read` and `settings:read`.
`PATCH /admin/audit/retention` requires `audit:read` and `settings:manage`.
Writes carry `expectedUpdatedAt` and reject concurrent changes.

With no settings row or a null retention period, history is kept indefinitely.
The UI requires explicit confirmation to enable or shorten a period. Supported
periods are 30, 90, 180 and 365 days; shortening also affects existing history.
Policy changes are audited transactionally. Installing the migration does not
enable retention or remove any existing records.

Once the backend is running, the worker checks every 15 minutes and expires at
most 1,000 entries per batch. Settings writes and deletion share a PostgreSQL
transaction advisory lock across panel instances. Missing settings/storage or a
database failure defers expiry; shutdown waits for an active batch to finish.
At very large volumes, expiry can lag behind the chosen retention window.

## Validation — 2026-11-26

- Backend: 285 suites / 2,475 tests passed; final audit and RBAC checks:
  7 suites / 71 tests passed after typed test cleanup.
- Frontend: 129 files / 502 tests passed, including URL filters, keyboard-accessible
  details, account/session isolation and explicit retention confirmation.
- Shared package runtime contracts: 2 tests passed.
- Disposable PostgreSQL/Redis: all 50 migrations applied; 20 suites / 82 tests
  passed with open-handle detection. The final indexed user lookup also passed
  all 5 audit database tests. Owned containers were removed.
- Shared types, backend and frontend builds passed. Scoped audit lint and
  `git diff --check` passed. The existing frontend chunk-size warning remains.
- The approved local migration preserved all 297 existing audit entries,
  enabled the insert trigger and left retention disabled. No historical backfill,
  production test entries, history deletion, commit or push was performed.
