# Granular service permissions — 2026-12-03

## Contract

`service:view` grants navigation to a service and its name, workload type, installation status and basic process state. It does not grant console access, resource metrics or limits, addresses, domains, software metadata, descriptions, artwork, player lists or Minecraft configuration.

The canonical catalog and action/read dependencies live in `packages/types/src/services/service-membership.types.ts`. Per-service grants are independent from global administrative RBAC. Owners resolve to the complete current service catalog.

| Data or module | Read permission | Mutation permission |
| --- | --- | --- |
| Resources and limits | `service:resources:view` | Administrator allocation controls |
| Assigned addresses and ports | `service:network:view` | Administrator controls only |
| Domains | `service:domains:view` | `service:domains:manage` |
| General settings and description | `service:settings:view` | `service:settings:update` |
| Artwork and avatars | `service:appearance:view` | `service:appearance:manage` |
| Console | `service:console:view` | `service:console:send` |
| Process controls | Basic process state | Individual `service:power:*` grants |
| Files | `service:files:read` | `service:files:write`; secrets remain separate |
| Backups | `service:backups:view` | Individual create/download/restore/delete grants |
| Environment | `service:environment:view` | `service:environment:manage` |
| Software and first-install configuration | `service:software:view` | `service:software:manage` |
| Service members | `service:members:view` | `service:members:manage` |
| Databases | `service:databases:view` | Management and credentials remain separate |
| Operations | `service:operations:view` | `service:operations:manage` |
| Schedules | `service:schedules:view` | `service:schedules:manage` |
| SFTP | Connect/read grants | Separate write and secret grants |
| Minecraft players | `service:minecraft:players:view` | Individual moderation/OP/gameplay grants |
| Minecraft worlds | `service:minecraft:worlds:view` | Management and world deletion remain separate |
| Minecraft configuration and MOTD | `service:minecraft:configuration:view` | `service:minecraft:manage` |
| Minecraft diagnostics | `service:minecraft:diagnostics:view` | `service:minecraft:manage` |
| Minecraft extensions | `service:minecraft:extensions:view` | `service:minecraft:extensions` |

Writes do not implicitly bypass read requirements. The member editor adds prerequisites when selecting an action and removes dependent actions when deselecting their prerequisite. The observer preset contains only `service:view`.

## API and interface boundaries

- Service summaries are projected using current grants; restricted fields are null/empty rather than copied from the full model. `isMinecraft` is a public workload-family flag so locked Minecraft menu items remain recognizable without exposing an Egg or game version.
- Basic process state is retained. The existing agent may collect telemetry internally, but user-facing runtime responses are projected at broker boundaries, including cached responses and responses returned after asynchronous dispatch.
- Optional dashboard reads for players and images do not run without the appropriate grants. Revocation is rechecked after asynchronous reads.
- Module routes authorize before mounting their content. Locked navigation remains visible. Read-only notices distinguish missing mutation rights from unavailable data or agent connectivity.
- Appearance and network settings do not load the general configuration aggregate. First-install software settings use `/configuration/software`; available Eggs are scoped by `serviceId`.
- Private images, world export chunks, job summaries, readiness details and membership lists have their own access checks. No frontend lock substitutes for API authorization.
- Service users cannot change allocated addresses or ports. Software/version saves use the panel allocation even if the actor cannot view its network details.

## Data migration review

`20261203010000_service_permission_prerequisites` is an additive data migration:

1. Existing `ServiceMember.permissions` retain all current entries and receive only missing read prerequisites for explicit existing actions.
2. Pending invitations receive the same prerequisite closure. Accepted invitation history is unchanged.
3. Bare `service:view` remains exactly `service:view`. Resource/network/domain/artwork privileges are not inferred from it.
4. No new mutation rights, secret rights, global roles, services, ports, worlds or installations are created or changed.
5. Explicit settings management does not implicitly grant domain or artwork management. Those are independent grants in the new contract.
6. The migration is repeatable and does not remove existing array entries. Only member rows that receive additions have their update timestamp advanced.

The local application database must not receive this migration without separate user approval. Existing non-owner action grants may require this prerequisite backfill before using their modules under the new contract. Owners already resolve to the full catalog without changing a global role.

## Validation

- Full frontend: 194 files, 920 tests passed; production build passed.
- Shared runtime exports and prerequisite semantics: 3 tests passed.
- Isolated PostgreSQL/Redis: 41 suites, 201 tests passed, including migration idempotency, unchanged basic viewers, invitation prerequisites and actual service access checks.
- Temporary PostgreSQL/Redis resources were removed by the test runner. No application database was modified during validation.
- Full backend: 348 suites, 3001 tests passed. The final user-artwork metadata projection was subsequently verified by 25 targeted suites / 168 tests, plus backend typecheck and lint.
- Frontend and backend TypeScript checks passed. New/changed frontend modules passed ESLint; translations were checked after separating the network and domain labels.
- Local application migration approval remains pending. The database test runner applied it only to its disposable database.

No agent deployment is required for this change. No Git publication is part of this task.
