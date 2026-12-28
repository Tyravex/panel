# Local release acceptance — 2026-12-28

Status: **finite acceptance checks passed; 24-hour observation running;
stable release not approved**.

This run uses the actual local working tree following the
[structure follow-up](structure-follow-up-2026-12-28.md). The panel source is based
on `0cb97d424b30257880b1b51224b21fc2c13750ca` plus uncommitted changes. It is a
development build, not an immutable stable release or green exact-commit CI.
The runtime proofs use clean agent source
`5384be40a29cc43bd907443614349234588993a1` and a separately built Linux helper.

## Completed evidence

| Check | Current result |
| --- | --- |
| Disposable PostgreSQL/Redis migration and integration suite | All 92 migrations, 67 suites / 352 tests PASS; owned containers removed |
| Installation planning, recovery, release packaging and host executor unit/fixture checks | 78 tests PASS |
| Real Docker update adapter | Signed fixture release switched successfully; data sentinel preserved; unhealthy candidate rolled back; owned resources removed |
| Real browser recovery | Headless isolated browser profile recovered during API restart without caching private API data or claiming premature success |
| Node.js application runtime | Empty install, later upload, start/stop/kill/restart, file operations, stopped-service backup/restore and changed environment PASS on owned service resources |
| SFTP | Real isolated transfer and access revocation PASS |
| Minecraft tools | Vanilla private RCON, player status, moderation, live-write protection, world clone/delete/activation, backups and ZIP export PASS; no public RCON port |
| Managed Minecraft software | Vanilla → Paper CHANGE preserved files, Fabric RESET started, RESTORE returned to Paper and its world; all four runtimes reached `Done` |
| Fresh Docker panel installation | Current backend/frontend images, migrations, setup readiness, Owner login, onboarding, persistence after restart and permanently closed setup PASS |
| Panel recovery | Real encrypted backup authenticated and restored into another empty test database; Owner/onboarding preserved, sessions revoked, panel not started on restore target |
| Optional plugin boundary | Actual backend/frontend builds without physical plugin roots PASS; missing delegated authorization remains rejected |
| Known dependency advisories | Both production-only and all-dependency audits report no known vulnerabilities; this is not proof of absence of security defects |
| Observation harness | 11 tests PASS, including monotonic duration, failure persistence, restart/build drift, cancellation and safe session renewal |
| Short actual observation | More than 60 seconds, two samples, zero failures, no restarts; own stack removed |

The structural-stage frontend/backend unit suites, lint, type checks and builds
are recorded separately in the linked follow-up report. They are not relabeled
as new database/integration tests here.

## Corrections made during acceptance

- Local generated metadata still named an older source commit. Regeneration before
  image construction now identifies the current source as development. The CI
  installation job generates the checked-out build identity before building images.
- Added a bounded, opt-in observation path to the existing isolated setup runner.
  Ordinary setup smoke behavior is unchanged when the duration is absent. CI runs
  the observation harness tests; CI does not silently start a 24-hour job.
- The first managed Minecraft software invocation used a Vanilla-only fixture
  without the required Paper/Fabric artifacts. That test invocation failed and is
  not counted as passed. A separate fixture was prepared for the required engines;
  the correct Paper/Fabric fixture passed the full CHANGE/RESET/RESTORE proof.
- The observation fixture initially reused a one-hour access cookie. Its probe
  now verifies refresh up front and renews on an authenticated GET returning 401;
  it retries that read once and never replays an installation or other write.
  Failed refresh fails acceptance. The initial long run was explicitly cancelled
  and cleaned up before the corrected run was started; it does not count toward
  the required 24 hours.

## Authenticated API load

Each stage ran for 30 seconds after warmup, with a two-second client think time,
200 test accounts, 1000 services and 40000 notifications in a separate PostgreSQL.

| Active users | Requests | p95, rounded | Errors | Peak waiting pool clients |
| --- | --- | --- | --- | --- |
| 10 | 158 | 16 ms | 0 | 0 |
| 50 | 756 | 14 ms | 0 | 3 |
| 100 | 1499 | 14 ms | 0 | 5 |
| 200 | 2999 | 16 ms | 0 | 11 |

All configured thresholds passed. The report is
`local-data/performance/performance-2026-12-28T03-50-00.787Z.json`.
This measures the authenticated API/SQL harness, not agents, uploads, actual games,
Support workflows or background queues. Other isolated acceptance containers shared
the host. It is not a production-capacity guarantee or a soak test. The runner
removed its own PostgreSQL container after the measurement.

## Long observation

The corrected 24-hour run uses project `tyravex-setup-test-d45885432e23`, separate from all
existing panel deployments and services. Its state is in:

```text
local-data/release-soak-tyravex-setup-test-d45885432e23/status.json
local-data/release-soak-tyravex-setup-test-d45885432e23/samples.jsonl
local-data/release-soak-20261228-v2.out.log
local-data/release-soak-20261228-v2.err.log
```

The live `status.json` is authoritative for `RUNNING`, `COMPLETED`, `FAILED` or
`CANCELLED`. This document does not predict its eventual outcome. Docker and the
host must stay running. The runner records API/PostgreSQL/Redis health, authenticated
reads, build identity, restarts and memory every minute; it cleans up only its own
stack at completion or normal failure. To request graceful cancellation, create an
empty `stop` file in that run's report directory and wait for cleanup.

The scope is a low-traffic panel/database observation. It is not a loaded
games/bots/agent soak, an external-provider delivery test, or production Linux
host acceptance. Memory series still require review after completion.

## Remaining release gates

- Finish and review the 24-hour observation; a short run cannot satisfy this gate.
- Run green CI against the final committed source, then select matching
  panel/agent/helper/plugin artifacts. No source was committed, pushed or tagged
  by this acceptance run.
- Verify the final signed distributable package and upgrade path for the exact
  intended release. The Docker adapter test uses signed fixture releases; it is
  not an upgrade of a production installation to the final 1.0.0 artifact.
- Complete production Linux/external-provider acceptance before advertising those
  deployment/integration capabilities. Browser service navigation and a single
  real panel-to-agent-to-service E2E scenario remain distinct from separate API
  integration and Go runtime proofs.

## Evidence location and data protection

Ignored logs are `local-data/release-acceptance-*-20261228.log`; the observation
launcher records its PID and image IDs in `local-data/release-soak-launch-20261228-v2.json`.
No application database, user service volume, running agent or existing panel
container was migrated or updated. Fixture credentials are not published in this
report. Existing local changes remain intact.
