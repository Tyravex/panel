# Backend module structure

Stack: NestJS, Prisma/PostgreSQL and Redis. Service execution uses the durable Agent command path.

## Existing organization

- `src/modules/<domain>`: NestJS controllers, DTOs, services and tests.
- `src/modules/services`: service drafts, ownership and membership.
- `src/modules/nodes/protocol` and `transport`: agent wire protocol and authenticated WebSocket.
- `src/modules/nodes/updates`: node Agent release checks and durable host-worker coordination; process supervision remains in the Agent repository.
- `src/modules/jobs`: existing dispatcher, worker and handler registry.
- `src/prisma`: existing NestJS Prisma module.
- `src/rbac`: existing RBAC module.
- `src/infrastructure`: shared infrastructure, including queue/Redis.
- `prisma/`: schema and migrations.

## Module boundaries

Controllers validate and authorize; services coordinate domain rules; repositories/Prisma persist state; workers run durable background tasks. Add `application/`, `domain/` or `repositories/` only when complexity justifies it. Never build a second queue, Prisma module, node transport or permissions layer merely for directory symmetry.

## Service lifecycle

Service installation must validate node assignment, resources and ownership/permissions; record an auditable state transition; enqueue work; deliver allowlisted operations to the authenticated Agent; and persist final results. Handle retries, idempotency, timeouts and node disconnections.

Authenticated agent sessions advertise supported runtime/workspace capabilities. The service command worker records and dispatches operations through the existing node transport; the agent performs the supported installation, lifecycle and workspace actions. Unknown outcomes require reconciliation rather than automatic replay. Retired legacy queue configuration is not the service execution path.

`services/workspace/service-workspace.broker.ts` remains the Nest facade and owns
the shared pending-request map, cache and lifecycle. `workspace-authorization.ts`
revalidates actors and ownership; `workspace-dispatch.ts` reserves and dispatches
operations; `workspace-results.ts` handles delivery/progress/final responses.
`workspace-broker.types.ts` contains internal coordinator dependencies, not public
contracts. Extraction must preserve existing transaction locks and uncertain-outcome
handling; no new queue, connection pool or transport is created.

## Administration operations

The existing Nest services remain public facades and keep their constructor
contracts. Operation functions receive the existing Prisma/client dependencies;
they do not register new providers or instantiate additional connections.

| Facade | Operation owner |
| --- | --- |
| `nodes/nodes.service.ts` | `nodes/administration/node-{creation,update,deletion}.ts` |
| `services/services.service.ts` | `services/configuration/assign-service-egg.ts` and `services/installation/prepare-service-installation.ts` |
| `eggs/eggs.service.ts` | `eggs/administration/egg-repository-operations.ts`, `egg-import.ts` and `custom-egg-operations.ts` |

Validation, transaction boundaries, row-lock order and audit writes belong to the
same operation. In particular, service preparation still locks Service before
EggRepository; node geography changes still coordinate with Location changes.
The extracted custom-Egg implementation preserves existing behavior and does not
introduce a user-facing route or relax controller authorization.

## Testing

Optional plugin enrichments use the shared SDK runtime in
`src/modules/plugins/sdk`. A timed-out promise still counts toward the per-hook
unfinished-work limit; do not free that slot merely because its caller stopped
waiting. Diagnostics identify the plugin and hook, with a separate cooldown for
each hook and allowlisted error codes only. Provider exception text can contain
secrets or SQL parameters and must not enter logs. Authorization providers remain
fail-closed; optional channel readiness does not grant access or deliver messages.

Run relevant Jest unit tests and backend build. Database integration tests use the guarded isolated runners; the preferred temporary runner creates PostgreSQL and Redis for one run. Never point them at development or production data. See [Testing](../testing/README.md).
