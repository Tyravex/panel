# Service authorization and agent execution

Status: existing implementation, documented on 2026-12-13.

## Context and decision

The panel authorizes users, stores Service configuration and records durable
operations. The separate Go agent executes supported Docker/workspace operations
for authenticated node sessions. Service membership is independent of global RBAC.

Command dispatch uses the existing node transport and service command worker.
The retired legacy Server queue is not a second service execution path.
`JOB_WORKER_ENABLED=true` is rejected by runtime configuration.

## Consequences

- A connected node still needs the required advertised capabilities and helpers.
- Requests validate ownership, permissions, installation and relevant state before
  dispatch; a disabled frontend action is not the authorization boundary.
- Lost responses and unknown outcomes require reconciliation. Automatically
  replaying a sent mutation could install, restore or change files twice.
- Shared wire/public contracts belong in `packages/types`; runtime implementation
  belongs to the owning panel module or agent repository.

Sources: [runtime configuration](../../apps/backend/src/runtime-config.ts),
[service command worker](../../apps/backend/src/modules/jobs/service-command.worker.ts),
[workspace broker](../../apps/backend/src/modules/services/workspace/service-workspace.broker.ts)
and [membership contract](../../packages/types/src/services/service-membership.types.ts).
