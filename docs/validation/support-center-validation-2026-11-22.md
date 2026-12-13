# Support Center 0.3 validation — 2026-11-22

## Implemented locally

- Typed notifications include ticket and service identity. Replies prefer the current eligible assignee; unavailable staff fall back to the active handling queue. Queue notifications are inserted in batches. Socket delivery follows commit; durable history is reconciled on refresh/reconnect/focus.
- Account-scoped mutation serialization, optional UUID idempotency receipts, shared database rate limits, HTTP 429/Retry-After, and frontend retry-key reuse prevent duplicate successful submissions.
- A common status policy rejects invalid transitions and avoids repeated status events. Reopening observes the 20-active-ticket capacity and cannot restore old access grants.
- Reviewed plugin migration `004_reliability` snapshots service identity, archives tickets on service deletion, revokes access, and retains conversations with the existing client/internal-note isolation. No core Prisma migration is added.
- Plugin registration is version 0.3.0. Operational endpoints require the new migration; the local plugin card offers an explicit update. PL/EN/DE each contain 215 matching keys.

## Checks executed

| Check | Result |
| --- | --- |
| Shared types build | PASS |
| Backend build | PASS |
| Frontend build | PASS |
| Backend unit/HTTP tests | 273 suites, 2362 tests PASS |
| Frontend tests | 117 files, 447 tests PASS |
| Shared package runtime exports | 2 tests PASS |
| Lint for new mutation/notification/status/migration modules | PASS |
| Plugin integration on disposable PostgreSQL | PASS |
| Plugin translation keys/interpolation validation | PASS |

The PostgreSQL harness verifies upgrades with pre-existing messages, migration checksums, internal notes, read cursors, concurrent claims, assignments, access approval/revocation, receipt replay/conflicts, rate limits, capacity across services, archived ownership after transfer, retained-data reinstallation and explicit schema removal. Notification delivery checks read the committed records outside the mutation transaction. The HTTP phase uses real JWT/session validation and two accounts, including account deactivation and session revocation. Its API listens only on `127.0.0.1` and closes before cleanup. The harness validates the ownership label before removing only its own temporary container.

The frontend build still reports a large bundle. The full frontend test run exited successfully but printed JSDOM network diagnostics; the targeted 57-test support/notification/translation run passed without those diagnostics. These results do not claim a clean global lint baseline.

## Deployment boundary

During the initial code-validation phase the panel database was not read or modified. Migration 004 first ran only in disposable PostgreSQL. Local activation was then separately and explicitly approved, as recorded below. Existing migration definitions 001–003 were not changed. No seed, commit, push or publication was performed.

The disposable-database HTTP test uses a controlled workspace adapter. The subsequent real-agent test is recorded below. The visual redesign and extraction/publication to `tyravex-plugins` remain separate work.

## Approved local activation and real-agent verification

The operator approved applying Support Center 0.3.0 and creating/removing two temporary accounts, sessions, a scoped role and one temporary service. The local native plugin was upgraded from 0.2.0 to 0.3.0 through the reviewed installer. Migration `004_reliability` is applied. Stored checksums for migrations 001–003 remained identical. No core Prisma migration or seed was run.

The ordinary API was not running. A short-lived test host bound its HTTP API only to `127.0.0.1:3000` and reused the configured verified Agent TLS listener on loopback. The existing Agent process reconnected; its binary and configuration were not changed. The test host disabled background schedules, automatic Egg updates, domain processing, stale-node expiration and global workspace recovery. Its installer worker used the actual production implementation with job/command source queries restricted to the new service ID. Only the two temporary identities could call browser routes on that host.

An enabled Universal Node.js Egg, JavaScript profile and manual-file source were used. The Agent installed the empty environment and left the application stopped. Tests then exercised the actual API, JWT guards, broker, WebSocket transport, Agent and Docker-backed filesystem:

- Staff requested read/write access; access before approval was refused.
- The owner approved the request; staff read and changed only a uniquely named test file.
- The owner independently read the file and verified the changed bytes.
- A known secret-file path was refused without the separate secrets scope.
- Owner revocation immediately blocked the next read.
- Direct owner consent to the assignee allowed reading while refusing writing.
- Expiring only that temporary grant blocked the next read without waiting 15 minutes.
- Closing the temporary ticket revoked its remaining consent records.

All those checks passed. The temporary host was closed. Cleanup verified service/node/managed labels before removing exactly one stopped test container, one test volume and its matching Agent state JSON file. It removed the two temporary accounts, their sessions and role, the temporary service/jobs/commands and notifications tied to the exact temporary ticket, including queue recipients. Operational audit entries are retained. All three original Service rows matched their preflight fingerprints after cleanup. No test account, role or session remains.

A final recheck detected that the existing Agent retained the temporary service in memory and recreated its state file. With all managed application containers verified stopped, cleanup restarted only the exactly verified original Agent executable with the same working directory/configuration, removing only the matching temporary state while it was stopped. The Agent was returned to its prior running state, without restarting any hosted application. This exposes a separate need for an explicit service-uninstall/state-retirement contract; simply deleting a container and state JSON while the Agent is running is insufficient.

Ignored evidence is under `local-data/support-live-validation/`: `preflight.json` and `run.json`. It contains identifiers, fingerprints and results, not credentials. The journal ends in `CLEANED`.

### Additional findings

The first immediate installation of the newly assigned service returned the sanitized `SERVICE_INSTALL_FAILED` before creating its runtime container or state file. One explicit retry after the ownership refresh succeeded. This is consistent with a possible race between the ownership snapshot and initial dispatch, but the generic Agent error does not establish the exact cause. The test did not change transport authorization, replay uncertain commands or modify any existing service to work around it. A separate follow-up should add safe stage/error diagnostics and reproduce immediate creation/dispatch.

The local permission table does not contain `service:install:any`, although it exists in the shared RBAC catalog. This test used the owner installation route and did not seed missing permissions or change existing role grants. Administrative installation permissions should be reconciled in a separately approved RBAC step.

The local-only helpers are in `apps/backend/scripts/support/`. They require `--confirm-local-panel`, reject a non-loopback/non-`tyravex` database and keep owned-resource cleanup separate from normal application startup. The live test does not run automatically as part of unit tests.
