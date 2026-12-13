# Prisma modularization and Service cutover validation

## Results

| Check | Result |
| --- | --- |
| Original schema vs file-only split | Empty SQL migration, exit code 0 |
| Modular schema validation | PASS |
| Prisma 7.4 client generation | PASS |
| Shared contracts build and runtime exports | PASS, 2 tests |
| Backend compilation | PASS |
| Frontend compilation | PASS; existing bundle-size warning remains |
| Backend unit/HTTP suite | 272 suites, 2358 tests PASS |
| Frontend suite | 115 suites, 429 tests PASS |
| Disposable PostgreSQL/Redis integration suite | 18 suites, 76 tests PASS |
| Scoped lint of changed projections, jobs and migration-test code | PASS |
| Independent Support Center database workflow | PASS |

The database integration run included `--detectOpenHandles` and completed without an open-handle report. Owned test containers and their temporary databases were removed.

The obsolete Server API and BullMQ worker tests were retired together with their implementations. Replacement/current tests verify authenticated retirement of generic job submission, owner-scoped public Service projections, safe job-history fields and actual database upgrades rather than retaining assertions for removed behavior.

## Real upgrade cases

- Original Server ownership and timestamps are preserved in the canonical Service; orphaned legacy workloads start as DRAFT.
- ServiceMember grants are converted through an explicit local permission allowlist.
- Existing memberships merge without duplicate `(serviceId, userId)` rows; original grants remain in the archive.
- Owners do not acquire redundant membership records.
- Historical job identity/status and canonical links are preserved.
- Unknown/global member grants, owner conflicts, identifier collisions, inconsistent job targets and active legacy jobs cause atomic rollback.
- Retired global Server role grants are archived without automatic broader Service grants.

## Native SQL constraints and query plans

Functional database tests exercise the Artwork target `CHECK`, later repository artwork targets and the partial unique default-artwork index. They inspect the scheduler/network/domain guards in the actual migrated database, verify plugin tables remain outside core public tables, and verify both Notification query shapes use their proposed indexes on a 20000-row fixture.

The independent Support Center test confirms plugin upgrade/reinstall, private-note isolation, staff claims, owner consent, scoped service access, revocation, pagination and plugin-only cleanup continue to work with the new schema directory.

## Local database preflight

The authorized read-only audit found 3 canonical services, 0 legacy servers, 0 legacy memberships, no legacy-linked jobs and no ownership conflicts. Four retired Server role assignments belonged only to Owner. Exactly these two migrations were pending:

- `20261122010000_service_members_cutover`
- `20261122020000_notification_query_indexes`

The sanitized report and aggregate Service fingerprint are stored in ignored `local-data/prisma-audit/`. Application environment files were not modified. No seed, Git staging, commit or push was performed.

## Approved local deployment

On 2026-11-22, after explicit user approval, `prisma migrate deploy` applied exactly the two migrations listed above to the local panel database. The guarded preflight rejected any additional pending migrations or changes to the approved legacy-record scope.

Post-deployment verification: PASS.

- All 3 Service rows have the same aggregate data fingerprint, excluding only the removed `serverId` column.
- Canonical membership count and fingerprint are unchanged; job count is unchanged.
- Current role grants are unchanged except for the four explicitly retired Server assignments, which remain in the archive.
- Server and ServerMember are absent from the public schema and preserved in `tyravex_legacy_hosting`; obsolete Service/Job `serverId` columns are absent.
- Both Notification indexes are valid and ready.
- No migrations remain pending and there are no unfinished migration records.
- The current compiled backend successfully reads all 3 services through its public projection, without legacy fields or encrypted configuration.

Sanitized evidence is saved in ignored `local-data/prisma-audit/deployment-before.json` and `deployment-after.json`. No service installation, lifecycle operation or seed was triggered.

## Domain-folder organization follow-up

The model files were subsequently grouped into eight folders: `identity`, `infrastructure`, `services`, `eggs`, `plugins`, `appearance`, `operations` and `system`. Infrastructure, Egg and plugin definitions were split by responsibility, producing 26 files while retaining all 41 models and 11 enums.

Validation for this file-only follow-up:

- Declaration checksums before/after formatting match for every model and enum; the main generator/datasource file is unchanged.
- Datamodel-to-datamodel comparison returned an empty migration, exit code 0.
- Prisma validation and client generation: PASS.
- Backend compilation after generating the client: PASS.
- Targeted service projections, job-history HTTP security and RBAC initializer checks: 4 suites / 31 tests PASS.
- Shared-contract runtime exports: 2 tests PASS.
- All 26 documented schema-file paths exist.

Original source files and the comparison baseline are preserved under ignored `local-data/prisma-domain-folders-*/`. This follow-up did not connect to the database, add a migration, run a seed or start a server.
