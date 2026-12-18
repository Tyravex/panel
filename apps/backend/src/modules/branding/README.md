# Panel branding storage

## Revision history and restoration

`PanelBrandingHistory` stores immutable identity snapshots separately from audit
retention. The first changed save preserves the previous installation identity
(or built-in defaults), then records the new state. No history is fabricated for
unchanged writes. A restoration appends a `RESTORE` revision linked to its source.

`GET /admin/branding/history` requires `settings:read` and uses bounded keyset
pagination (at most 30 entries). `POST /admin/branding/history/:id/restore` requires
`settings:manage`, a trusted mutation origin and the current `expectedUpdatedAt`
token. It uses the normal validated write path: asset checks, optimistic concurrency,
snapshot and audit all occur under the same advisory transaction lock. Existing
branding PATCH and upload mutations use the same origin policy. History responses
are never cached by HTTP intermediaries.

Apply migration `20261218010000_branding_history` before using writes/history.
Panel database backups include this table; preserving appearance during reset
preserves its history too. Audit actor IDs are historical identifiers rather than
foreign keys, so deleting an account does not erase the identity rollback trail.

## Image quota and explicit cleanup

Branding images live in the private `PANEL_BRANDING_DIRECTORY` (default:
`local-data/panel-branding`). Uploads normalize images and address them by SHA-256.
`PANEL_BRANDING_STORAGE_LIMIT_BYTES` bounds regular-file usage in that directory;
the default is 100 MiB and valid settings range from 5 MiB to 1 GiB. Unknown files
consume quota but are never removed by branding cleanup.

Uploads, branding changes, history restoration and explicit cleanup share the
PostgreSQL advisory transaction lock `(847201, 6)`. Existence checks for saved
hashes run inside that lock. Deduplicated uploads refresh their modification time
so that an open form receives the same 24-hour grace period as a new upload.

`GET /admin/branding/storage` exposes aggregate counts/bytes to `settings:read`.
`POST /admin/branding/storage/cleanup` accepts an empty JSON object and requires
`settings:manage` plus a trusted mutation origin. It never runs automatically.
The audit entry includes the actor and aggregate deleted counts/bytes only.
Each explicit cleanup first commits an auditable intent with a `cleanupId` and
planned counts. A second locked transaction refreshes references before removing
files and records the result with the same identifier. If result logging fails,
the durable intent remains and a best-effort failure record contains a safe error
code without claiming an unverified deleted count.

Cleanup preserves images referenced by the current settings **or any branding
history entry**. Only recognized, intact PNG/WebP assets older than 24 hours
and absent from that complete reference set qualify. Missing history schema
fails closed; symlinks, junctions, unknown files, malformed images and directories
are never cleanup targets. No filesystem paths appear in the API response.
Overview requests share a short 10-second aggregate cache, invalidated by local
uploads/deletions and cleanup. Other backend instances may expose totals up to
10 seconds old; quota enforcement and explicit cleanup always inspect fresh files.
