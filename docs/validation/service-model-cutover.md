# Canonical Service model and modular Prisma schema

## Local audit

The read-only audit on 2026-11-22 found 3 canonical services, no Server rows, no ServerMember rows, no legacy-linked jobs and no owner conflicts. Four retired Server permission keys each had one role assignment. The audit did not read service environment values, account credentials or Agent tokens.

The original 1038-line Prisma schema was split into domain files. Before model changes, a datamodel-to-datamodel comparison returned an empty migration. The active schema has 41 models and 11 enums. A later file-only reorganization groups them into 26 files across 8 domain folders. Ownership is documented in `apps/backend/prisma/README.md`.

## Active application model

- Service and ServiceMember are the canonical hosting records. The generated client no longer exposes Server or ServerMember delegates.
- Legacy Server REST registration and unused Server cards/types are retired.
- The obsolete BullMQ server dispatcher/worker are no longer registered or present. Service execution continues through the existing durable Agent command path. `JOB_WORKER_ENABLED=true` fails explicitly; `SERVICE_AGENT_COMMANDS_ENABLED` retains its current meaning.
- Generic `POST /jobs` returns authenticated HTTP 410. Installation, lifecycle and backup operations use their existing service-specific endpoints and authorization checks.
- Generic job history remains requester-scoped, returns at most the latest 100 entries, and selects public status fields rather than installation payloads or queue metadata.
- Public Service reads use a dedicated projection and shared `ServiceSummary` contract. Encrypted configuration, legacy relations and internal container configuration are excluded.
- Service-scoped permission names and membership response contracts live in `packages/types/src/services`. They remain separate from global administrative RBAC.

The existing Service membership management/authorization behavior is retained; this schema migration does not introduce a new sharing UI or additional delegated operations.

## Data migration

`20261122010000_service_members_cutover` is one PostgreSQL transaction. It locks affected hosting tables, validates the source and then:

1. Reuses an explicitly linked Service or creates a deterministic `legacy-service-<id>` draft for an unlinked Server, preserving owner/name/creation date. Unclassified legacy records use the existing `other` category. Historical online flags do not imply a successfully installed Agent environment.
2. Copies ServerMember grants to ServiceMember, translating only the ten explicitly supported `server:*` membership keys to their `service:*` equivalents. Existing canonical grants are retained and merged without duplicate membership. Owner memberships are redundant and remain only in the archive.
3. Relinks terminal legacy jobs without changing their IDs, status, requesting users or payload history.
4. Archives the four retired global Server permission definitions and their role links. No broader Service privileges are granted automatically; existing Service RBAC remains intact.
5. Moves the original Server/ServerMember tables and ID mapping into the inert `tyravex_legacy_hosting` schema, then removes obsolete `serverId` columns from Service and Job. Archive rows do not participate in authorization and do not prevent deletion of current accounts.

Unknown member grants, conflicting owners, identifier collisions, inconsistent job targets or active legacy jobs abort the entire migration. Their data is not silently discarded or replayed.

Historical archive cleanup is a separate explicit operator decision. The archive is not part of the active Prisma schema, and old migration files remain intact.

## Notification indexes

`20261122020000_notification_query_indexes` adds `(userId, createdAt, id)` for chronological snapshots and `(userId, id)` for cursor-based history. The local audit found only the Notification primary-key index. A PostgreSQL test fixture with 20000 notifications verifies a sequential-scan baseline and use of the corresponding proposed indexes for both query shapes.

Existing schedule/Agent/workspace indexes were reviewed and retained. No automatic history or audit deletion is introduced.

## Validation and operation

CI validates the entire schema directory, generates one client, builds shared contracts/backend and runs real migration/SQL-constraint tests in disposable PostgreSQL/Redis. Tests also cover membership transfer/merge, ownership conflicts, unsupported grants, active legacy work, data preservation and atomic rollback.

Plugin business tables remain managed by their own installation migrations and schemas. Core schema tests verify that Support tables are not introduced into public core tables.

Retired source files were copied byte-for-byte to ignored `local-data/prisma-audit/retired-source/` before removal so local unpublished edits remain recoverable. The original pre-split schema and the sanitized read-only audit are also under `local-data/prisma-audit/`.

Applying the two new migrations to the panel database requires explicit approval after validation. This task does not run the application seed. After deployment, verify that the canonical service and membership counts match the preflight, legacy records exist only in the archive, and the two Notification indexes exist.

Local deployment was approved and completed on 2026-11-22. Verification confirmed 3 unchanged services, unchanged canonical memberships/current grants, four archived retired role assignments, both valid Notification indexes and no pending migrations. The current backend projection successfully read all three services. See `prisma-modularization-validation-2026-11-22.md` for the validation record.
