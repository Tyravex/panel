# Notification, plugin and documentation verification

Local verification on 2026-12-18. This record covers the notification checkpoint
`ab3af87` in the panel, plugin checkpoint `8b61235`, and the follow-up optional-hook
diagnostic fix. It is not a stable-release declaration or evidence of remote CI.

## Changes and boundaries

- The checkpoint preserves contextual notification scopes, administrative alert
  policies, read-aware reminders, shared navigation, semantic configuration
  previews and nine local sound presets.
- Optional-hook diagnostics now include plugin ID, hook and a sanitized code,
  throttled per hook. Arbitrary exceptions, SQL parameters and webhook URLs are
  excluded. The unfinished-work cap and fail-closed authorization are preserved.
- The local backend configuration lacks a usable `PANEL_SECURITY_KEY`. The
  Discord plugin's optional availability probe therefore reports no recipients
  without querying provider storage or emitting recurring hook failures.
  Encrypted writes and deliveries still require a valid original key. No key was
  generated, replaced or displayed, and no webhook was sent.
- The canonical provider change and its tests are in `tyravex-plugins`. Source
  locks were reviewed and synchronized into the panel's required build mirrors.
  The User Last Seen login regression test now verifies structured diagnostics
  and checks that private exception contents do not enter the log.

## Ownership review

Operator instructions belong in the English `docs` repository. The notification
handbook and a new administrative-alert guide were updated there, including its
navigation. Existing panel forwarding notes remain for old links. Architecture,
test instructions and validation records remain code-local.

Plugin manifests, translations, migrations, implementation documentation and
authoring sources remain in `tyravex-plugins`. The 208 reviewed native source
files synchronized into the panel are intentional build inputs. No misplaced
authoring files requiring a move were found; deleting these mirrors would break
reviewed native builds. No plugin-specific schema SQL or identifiers were found
in the host modules/shared types in the targeted ownership search.

The plugin README had stale draft/published version descriptions; they were
corrected. German source is local draft 1.2.24; the package registry remains at
1.2.14. Public registry metadata and earlier archives were not modified.

## Verification

| Check | Local result |
| --- | --- |
| Backend default Jest suites, final rerun | 3,626 tests / 417 suites passed |
| Frontend Vitest | 1,460 tests / 304 files passed |
| Shared type contracts | 27 tests passed |
| Host plugin composition tooling | 17 tests passed |
| Disposable PostgreSQL/Redis integration run | 312 tests / 62 suites passed |
| Entire migration chain on fresh disposable database | 89 migrations passed |
| Whole panel production build | Passed |
| Physical pluginless backend/frontend builds and authorization smoke | Passed |
| Installation/configurator/release tooling | 85 passed; two opt-in checks then ran separately |
| Opt-in Docker Compose configuration checks | Both passed; no deployment started |
| Canonical plugin source/theme tooling | 80 tests passed; all three source inventories verified |
| German translation parity with local panel | All 33 modules passed |
| English handbook | Three tests, link checks and production build passed |
| Changed hook files lint and backend typecheck | Passed |
| Runtime dependency audit | No reported vulnerabilities |
| Complete dependency audit | 11 moderate findings; no high/critical findings |

The moderate findings are in development tooling paths through `glob` and
`minimatch` (Nest CLI/Jest). Resolving them requires review of upstream/toolchain
major-version compatibility; no forced transitive major override was introduced.
Dependency audits do not prove absence of application vulnerabilities.

The full backend rerun initially caught one old User Last Seen assertion for the
former warning string. After updating the canonical test, all 417 suites passed.
Expected negative HTTP/policy tests can log rejected payloads or unavailable
fixture transports; those messages are not evidence of a live-panel failure.

Detailed command output and machine-readable preservation records are kept in
ignored local-data files prefixed `post-checkpoint-`, `plugin-hook-`,
`plugin-readiness-` and `notification-sounds-local-`.

## Local activation

Only `20261218140000_notification_sound_catalog` was pending. It was applied to
the explicitly approved local database after isolated tests. Before/after checks
confirmed five users, three services, two nodes and 132 notifications; preference,
configuration and notification-history hashes remained unchanged. Migration
history now has no pending source migrations. The migration did not seed data or
enable retention.

The existing Nest watcher refreshed the local API automatically. A guarded manual
restart stopped before acting when the listener PID changed, preventing a second
instance. Health confirmed API, PostgreSQL and Redis readiness. A read-only probe
using the compiled runtime returned no Discord recipients and zero optional-hook
warnings. This is not a claim of external Discord delivery acceptance.

No Docker panel deployment was updated. No agent or service container was
restarted. Temporary database tests cleaned up their owned containers.

## Remaining stable-release gates

1. Green CI for the exact final panel, agent/helper, plugin and documentation
   commits, rather than inheriting older CI outcomes.
2. Clean installation, upgrade and verified restoration on an intended Linux
   production host before advertising that deployment method as accepted.
3. A recorded 24-48-hour observation of the final candidate, including queues,
   resource growth, restarts and interrupted agent/backend connections.
4. Real provider checks for each integration advertised as supported. Unconfigured
   SMTP/Discord and local fixtures are not successful external delivery tests.
5. Select matching component versions and publish reviewed immutable plugin/Egg
   assets, the stable panel/agent packages, signatures/checksums and release notes.
   A commit, source push or Git tag alone does not publish an update package.

Notification expansion ideas such as Web Push or richer cross-provider delivery
history are separate product work; they are not silently added as 1.0.0 gates.
