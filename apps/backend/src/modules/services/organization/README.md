# Personal service organization

This module stores private presentation preferences, not service ownership or access grants. `GET/PUT /user/service-organization` always derives the account ID from the authenticated session. The service list and organization API share `personalServiceScope`, so a saved group cannot expose a service that is absent from the personal dashboard.

`UserServiceOrganization` stores one JSON document and an increasing revision per account. Revision zero means no row exists yet. Creation uses the primary key to resolve concurrent first writes; subsequent writes compare and increment the revision in a transaction. A stale browser receives HTTP 409 and must reload the latest layout. Reads prune service IDs after access is revoked without creating or changing database rows.

The contract and limits belong to `packages/types/src/services/organization`. DTO validation rejects unknown fields, duplicate assignments, invalid group names and unsupported preferences. Account deletion cascades to its layout. The reset inventory classifies the table as account data; no foreign key from a group can accidentally retain or delete a service.

Tests are in `test`: policy/service tests, HTTP validation, and real PostgreSQL concurrency/constraint/isolation tests. Database tests require the guarded disposable PostgreSQL target and run through `pnpm --filter backend test:database:temporary`. Never point them at an application database.
