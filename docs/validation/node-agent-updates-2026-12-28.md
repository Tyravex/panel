# Node Agent updates — 2026-12-28

Status: **implemented locally and validated; host activation and signed release publication pending**.

This record covers the local Panel, Agent and German plugin working trees. They
include earlier uncommitted structural work. No commit, tag or remote publication
was performed by this task, and no existing node Agent or service was restarted.

## Delivered boundaries

- Panel: node-owned update policy and history; observed Agent hello version;
  stable/testing release checks; administrative notifications; password-confirmed,
  expiring installation plans; node-token worker endpoints and durable receipts.
- Agent: independent updater supervising only its own Agent process; signed
  manifests, exact platform/helper bundles, bounded HTTPS downloads, identity and
  health checks, protected journal and exclusive host lock, verified rollback.
- Release pipeline: matching Agent/workspace/SFTP binaries and updater for Windows
  amd64 and Linux amd64/arm64; required protected signing secret; detached manifest
  signature; no use of source archives as installation packages.
- UI: existing Node Agent screen, compact shared panel styling, scoped requests,
  reviewed plan dialog, durable phases/progress/history and activation guidance.
- Localization: PL/EN and German plugin labels, including audit and notification
  presentation. German 1.2.31 is prepared locally with a versioned reference and
  package; it is not published or installed by this task.

## Safety and compatibility

The protocol is v1. Signed manifests must match that protocol, the requested
version and the exact platform's helper membership. The candidate must report the
expected executable identity; completion additionally requires local health,
ownership readiness when services are enabled, and the same new version connected
to the Panel. This is a runtime compatibility check, not an assertion that every
future Agent version is compatible with every Panel release.

The same Node reservation coordinates update claims with lifecycle dispatch,
mutable workspace operations, service transfers and SFTP leases. Active or
uncertain work blocks claiming; new mutations cannot enter after the claim. Read
requests remain possible. Service/Node lock ordering is kept consistent for
mutations. Existing sessions are allowed to finish before the updater starts.

No configuration, token, service volume or database is replaced. The managed
daemon still loads `config.yml` from its existing working directory. The updater
rejects another filename instead of silently starting with different settings.
Windows ACLs and host service account/Docker access require operator configuration.

An unconfirmed rollback keeps the reservation. Restarting the same supervisor
with its journal recovers the previous directory; deleting a journal or forcibly
clearing the database reservation is not a supported recovery method. Progress
comes from actual worker phase receipts; the UI does not simulate elapsed progress.
Panel logs are bounded phase/time/progress events, not raw daemon output.

Automatic release detection is enabled by policy; installation remains a reviewed
manual action. The updater itself remains host-managed to avoid replacing its
own running executable during an Agent switch.

## Completed validation

| Check | Result and boundary |
| --- | --- |
| Backend full unit/HTTP suite | 444 suites / 3822 tests PASS |
| Frontend full suite | 330 files / 1592 tests PASS |
| Disposable PostgreSQL and Redis full integration suite | All 93 migrations; 68 suites / 357 tests PASS; owned resources removed |
| Final update/SFTP PostgreSQL regression | 2 suites / 12 tests PASS, including lease exclusion and waiting before claim |
| Final release selection, HTTP authorization and command dispatch regression | 3 suites / 19 tests PASS |
| Final update UI, real notification translation and i18n checks | 4 files / 13 tests PASS |
| Agent repository | `go test ./...` PASS; targeted `go vet` PASS; Windows updater build PASS |
| Linux updater execution | Compiled static Linux test binary executed in an isolated BusyBox container with only that binary mounted, no network outside loopback, no service data or secrets; signature/download/journal/process switch/rollback/interrupted recovery tests PASS |
| Platform build checks | Linux amd64 and arm64 updater cross-builds PASS; arm64 execution not tested |
| Panel builds and static checks | Backend/frontend builds and targeted lint/type checks PASS |
| German plugin | All 33 reference files match the current Panel key/interpolation contract; local language archive built successfully |
| Local application | Migration `20261228010000_node_agent_updates` applied after isolated tests; Prisma reports all 93 migrations up to date |

The full suites preceded the last focused SFTP and UI regressions; their counts
are recorded separately rather than added together. The full database command
emitted Jest's delayed-exit warning, subsequently exited successfully and removed
its owned containers. The focused final database run exited without that warning.
Default Agent tests do not enable every opt-in service Docker integration test.

The unrelated 24-hour release observation started earlier is not evidence that
this new updater has completed a 24-hour production soak.

## Deployment still required

1. Agent `v0.5.0-rc.1` is published with `agent-update.json`, `agent-update.sig`,
   the reviewed public key and exact platform binary assets. Linux and Windows
   CI, including race checks, and all release build jobs passed. The private
   signing key is supplied through the release secret, never browser forms or Git.
2. Provision the corresponding trusted public key and install the independent
   updater on each node. Review the systemd/Windows startup template and existing
   environment, then replace the old Agent launcher with the supervisor.
3. Perform a final smoke update using the actual published signed assets and host
   service account, including reconnection and recovery. No such real-node update
   was executed during this task.

The owning operational instructions are in the Agent repository's
`docs/agent-updates.md`; implementation boundaries are documented in
`apps/backend/src/modules/nodes/updates/README.md` and the frontend update feature.

## Navigation follow-up — 2026-12-28

The administration sidebar now owns a separate **Updates** section with **Panel**
and **Agents** entries. Existing panel update URLs remain valid. Agents uses
`/admin/updates/agents` and `/admin/updates/agents/:id`; node details and update
notifications link to the same full Agent update component instead of embedding
another copy. `settings:read` gates Panel navigation and `node:read` gates Agents;
existing management/password checks still gate installation.

The read-only `GET /node-agent-updates` endpoint selects public fields and one
latest operation per node, with deterministic ordering, name search and pages of
25 nodes. It shares the release cache and does not create per-node state or load
every history. Missing receipts are shown as uncertain, not as confirmed success.
No additional migration or running-node update is required by this follow-up.

Follow-up validation: full frontend **332 files / 1599 tests PASS**; focused HTTP
authorization/release tests **2 suites / 6 tests PASS**; isolated PostgreSQL/Redis
update integration **1 suite / 8 tests PASS**, including 26-node pagination and no
credential leakage. Backend/frontend type checks, builds, targeted lint and the
33-file German translation contract passed. Owned database test containers were
removed. Type checking also exposed and fixed a nullable SourceFile closure in
the existing i18n audit helper; the helper still audits TS/TSX compatibility files.

## Release validation follow-up

The first candidate's GitHub CI passed five jobs and exposed one failure in the
real-browser passkey integration fixture. Chromium startup now reports bounded
stderr and process failures, with bounded CDP startup and keep-alive cleanup.
The disposable Linux Actions fixture uses its required Chromium sandbox flags;
Windows Edge bypasses its compatibility relaunch so the test retains ownership of
the browser process. Production browser and passkey security settings are unchanged.
The isolated Windows PostgreSQL/Redis browser test passed registration,
authentication and replay rejection and removed its owned test containers.
The final commit must still pass all six CI jobs before the Panel tag is published.

German Language Pack `1.2.31` is independently published; all three plugin CI jobs
passed. Committing or publishing does not restart the observation already running
against `0cb97d424b30257880b1b51224b21fc2c13750ca`, nor upgrade its frozen build.
