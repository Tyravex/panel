# Node Agent updates

This module coordinates **node Agent** releases, independently of panel deployments.

- `agent-releases.ts`: bounded official GitHub checks, shared cache, ETag and channel selection.
- `node-update-inventory.service.ts` / controller: read-only, paginated inventory for Updates → Agents; public fields, one latest operation per row, shared release cache and no per-node status writes.
- `node-updates.service.ts`: per-node settings, review tokens, idle checks, enqueueing and notifications.
- `node-update-worker.service.ts`: node-authenticated polling, claims, progress receipts and completion checks.
- `node-update-reservation.ts`: Node-row serialization shared with mutable workspace and lifecycle dispatch.
- `node-updates.controller.ts`: browser RBAC/password boundary and separate node-token worker endpoints.
- `test/`: release selection, HTTP authorization and isolated PostgreSQL concurrency/recovery proofs.

Public contracts belong in `packages/types/src/nodes/node-updates.types.ts`.
Prisma models belong in `prisma/models/infrastructure/agent-updates.prisma`.
The host supervisor, signed manifest implementation, release signing job, OS startup
templates and operational guide belong to the **Agent repository**, under
`internal/agentupdate`, `cmd/tyravex-agent-updater`, `cmd/sign-agent-release` and
`docs/agent-updates.md` respectively. Do not copy its process runner into the Panel.

Plans are in-memory, bounded and expire after ten minutes; they authorize only an
exact node/version/platform/worker observation. Approved operations are durable.
The partial unique index reserves a node for PENDING/RUNNING/UNKNOWN operations.
A missing receipt is never retried as a second installation. Only verified
reconnection releases an uncertain switched/recovered operation.

The worker can poll and report during panel maintenance. These endpoints require
the node token even though they do not use browser authentication. No credentials
are accepted in admin form payloads except transient password confirmation.

The first release enables automatic **detection**, with explicit installation
approval. Unsigned historical releases are visible but not installable. A real
deployment needs a trusted Ed25519 public key, its matching protected release
signer and an enabled host supervisor. No existing Agent/container is restarted
merely by deploying the Panel migration.
