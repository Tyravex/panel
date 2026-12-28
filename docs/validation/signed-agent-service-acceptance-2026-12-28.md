# Signed Agent and service acceptance — 2026-12-28

## Artifacts and isolation

The acceptance runner builds the actual signed Panel `1.0.0-rc.11` package at
`2ecfa204630d6008cb0517d63f16058e870d27d4`. The initial Agent is the published
Linux AMD64 `0.4.6`; the update target is the published, signed `0.5.0-rc.1`.
The Panel manifest signature, archive hash and build identity are checked before
building images. Agent archives are checked against their release checksums;
the supervisor verifies the signed update against the independently pinned key.

Each attempt has a unique Compose project, fresh PostgreSQL/Redis, a private
nested Docker engine and temporary credentials. The nested engine never receives
the host Docker socket. Existing deployments, services, agents and databases are
not updated. Cleanup checks the project labels and exact temporary root before
removing the runner's resources.

## Completed update acceptance

Project `tyravex-agent-test-eff90d1a4d78` completed all eight checks and was removed:

- The real old Agent and independent update supervisor connect to the Panel.
- A second supervisor cannot obtain the same update-state lock.
- Official release discovery finds the signed target package.
- Killing only the switched candidate causes a verified rollback to `0.4.6`.
- A subsequent, separately approved test operation installs `0.5.0-rc.1`.
- Success follows reconnection and health checks, with matching executable helpers.
- The canary container retains its PID, start time, restart count and stored data;
  the node configuration and token retain the same configuration hash.
- Independent history reads retain both the rollback and successful outcome.

Evidence: `local-data/tyravex-agent-test-eff90d1a4d78/result.json` and
`local-data/agent-update-release-smoke-20261228-v4.log`.

## Service acceptance status

The Node.js part of the combined scenario passed: empty-environment installation,
file upload, real start/stop/restart, stdin/stdout round trip and archive restore
with verified file content. The application contains no provider token and does
not log into Discord or Telegram.

Minecraft `1.21.4` also passed installation from the official local Egg definition,
start/stop/restart, player-status readiness, console output and a real archive
restore. The restored `world/level.dat` SHA-256 matched the saved world's file.

A separate account with only `service:view` was denied console, network,
environment, player-list, file-list and power access. Adding only file-read access
allowed the fixture file to be read while writes remained denied. Membership
revocation removed service access.

The final combined acceptance has **11 passed checks** in
`local-data/tyravex-agent-test-e0daf5933921/acceptance.json`.

Fixture corrections established so far:

- Service command execution requires `SERVICE_AGENT_COMMANDS_ENABLED=true`.
  The runner enables it explicitly only in its disposable backend.
- Service environment delivery requires verified HTTPS. The runner uses a
  disposable certificate trusted by the Agent and a loopback TLS proxy. Only
  that explicit proxy address is trusted by Express; TLS verification and the
  backend's dropped capabilities remain enabled.
- Failed terminal installation jobs now stop the test immediately instead of
  consuming the entire polling deadline. Status-only HTTP diagnostics omit
  credentials, request bodies and query strings.
- Docker-in-Docker must use the official entrypoint to initialize nested cgroup
  v2 controllers. Directly executing `dockerd` allowed the unlimited canary but
  failed real helpers with RAM/CPU limits. A separate disposable preparation test
  failed before this correction and passed afterward, with limits unchanged.

## Local dispatch correction

The real service scenario exposed a dispatch ordering defect: a newly created
service could receive an irreversible command before its assignment was published
to the Agent. A deterministic WebSocket regression reproduced the premature
claim. The local fix tracks the current session's published, unexpired assignments
and requests a fresh snapshot before allowing the durable claim. Commands remain
`PREPARED` while waiting; no sent command is automatically replayed.

The four transport/ownership/worker suites pass 62 tests after the correction,
including expired leases, replacement sessions, removed assignments and failed
socket sends. The existing command-race suite passes 14 tests after its fixture
was corrected to assign the service it dispatches. Backend TypeScript and lint
for changed TypeScript files pass. Full backend validation passes **444 suites /
3827 tests**.

The combined candidate run uses an explicit two-file source overlay on the
verified RC.11 base. Each source file and its SHA-256 are recorded in
`local-source-overlay.json`. These images are **local candidates**, not unchanged
signed RC.11 artifacts. The observation began from the recorded working-tree
overlay before its commit. The correction is included with this validation
report; no existing panel has been upgraded to it.

Earlier aborted fixture attempts were cleaned up and are not acceptance passes.

## Additional checks

- Release packaging, manifest, build identity and runtime dependencies: 16 passed.
- Observation duration, authenticated renewal, cancellation and failure reporting:
  11 passed.
- New runner/helper files pass Node syntax checks.

## Observation and release limits

The pre-existing low-traffic observation of build `0cb97d4` is independent of
these tests. Its live status is in
`local-data/release-soak-tyravex-setup-test-d45885432e23/status.json`. It does not
prove the behavior of RC.11 or its Agent update path.

The local candidate observation started at `2026-12-28T19:02:46Z`
(20:02:46 Europe/Warsaw). Its authoritative state is
`local-data/tyravex-agent-test-e0daf5933921/observation/status.json`.
At `2026-12-28T19:45:13Z`, 37 samples had passed with zero failures and the run
was `RUNNING`. Completion is due no earlier than 24 hours after its start;
the live status file remains authoritative. It checks API/SQL/Redis health, authenticated
session renewal, build-base identity, Agent/supervisor connection, unchanged
canary process/data, heartbeat freshness, container restarts and memory.
Minecraft and Node lifecycle tests finish with those applications stopped;
the long observation uses a separate running canary. It is not a loaded game or
a live Discord/Telegram provider test.

The combined runner starts a separate 24-hour candidate observation only after all
service assertions pass. `RUNNING` is not a completed acceptance result. A full
observation and review, production Linux host acceptance and provider-specific
integration checks remain release gates. These tests do not justify promoting
the candidate to stable `1.0.0` yet.

The dispatch correction still needs green CI for its committed source and a
matching new signed release before it can be installed from a release package.
No application database migration is needed for this correction. Committing and
pushing the source does not restart either observation or update existing runtime
containers. A successful CI run is independent of the pending 24-hour result.

## Running the isolated scenario

Run `scripts/release/test/agent-update-release-smoke.cjs` with explicit
`TYRAVEX_TEST_AGENT_UPDATE_ACTIVE=1` and an independently trusted
`TYRAVEX_TEST_PANEL_KEY_FINGERPRINT`. Set `TYRAVEX_TEST_SERVICE_ACCEPTANCE=1` to
include service tests and `TYRAVEX_TEST_AGENT_SOAK_SECONDS=86400` for the subsequent
observation. Artifacts must already exist in the configured local directories.
The process needs Docker access and permission to create its own disposable
containers, volumes and test database. It never installs into an existing panel.
`TYRAVEX_TEST_LOCAL_OWNERSHIP_FIX=1` explicitly selects the recorded local overlay;
without it the signed source remains unchanged.

An observation can be cancelled by creating an empty `observation/stop` file in
that attempt's report directory. Wait for normal cleanup; do not remove shared
Docker resources or terminate unrelated Node processes.
