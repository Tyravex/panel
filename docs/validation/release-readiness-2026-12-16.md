# 1.0.0 acceptance preparation — 2026-12-16

Status: local/source verification completed as recorded below; target-host and
24–48-hour acceptance remain pending. No stable release or deployment is claimed.
The associated source baseline is in the [release gate record](../releases/v1.0.0-readiness.md).

Follow-up: the operator chose **local acceptance only**. Native installation,
Node.js/Minecraft lifecycle, SMTP/TLS and additional security/database results
are recorded in the [local acceptance report](local-acceptance-2026-12-16.md).

## Verified evidence

| Check | Result and boundary |
| --- | --- |
| Baseline panel CI | [Run #107](https://github.com/Tyravex/panel/actions/runs/49665893339): all five jobs passed, including images/setup, database contracts and updater adapter rollback |
| Baseline agent CI | [Run #24](https://github.com/Tyravex/agent/actions/runs/49664610997): Linux/Windows vet, tests/build and Linux race tests passed |
| Baseline plugin CI | [Run #12](https://github.com/Tyravex/tyravex-plugins/actions/runs/49665161553): passed, including versioned German references |
| Upgrade/account/reset/SFTP database tests | Four suites / 23 tests passed in temporary PostgreSQL 15 and Redis; all 74 migrations applied only to disposable targets |
| RC.5 preservation fixture | Existing users, installed services, membership grants, sessions and node assignments survived the additive account migration; credential cascade affected only the deleted account |
| Updater/install/recovery checks | 63 Node tests passed: signed package preparation, trust rejection, locks, persisted state, supervisor recovery, backup authentication and compatible rollback guards |
| Actual console/SFTP Docker proof | Six selected Go tests passed; unique temporary resources only, file transfer/revocation, quota/secret/protected-port boundaries and SSH proof-of-possession checks |
| Egg catalog | Validation passed; 169 tests passed, two Windows symlink-creation cases skipped. Eight Egg definitions and 17 application profiles validated; one application profile has an installer contract |
| English handbook | Three tests and the VitePress build passed after updates to guides, navigation and reviewed source metadata |
| Agent release identity | Corrected the stale linker package path; the executable test reads actual workflow flags and verifies version, full commit and build time |
| Agent/helper platforms | Seven cross-builds passed: Windows amd64 agent, Linux amd64/arm64 agents and their workspace/SFTP helpers. Linux ELF machine types were checked; ARM64 was not runtime-tested |
| Private security reporting | GitHub setting was enabled and read back as true. No report was created or sent |

These are source/fixture checks. No application database was reset, no existing
service volume was changed and no running panel/agent was updated.

The agent workflow/helper packaging correction is recorded in source
[`7175ab6`](https://github.com/Tyravex/agent/commit/7175ab6).
Its new CI is separate from the historical baseline run listed above.

## Authenticated API performance

Each measured stage ran for 30 seconds with a two-second client think time,
following warmup. Fixtures used 200 users, 1,000 services and 40,000 notifications.
The API and PostgreSQL ran on the same local host with a separate client process.

| Concurrent users | Requests | p95, rounded | Errors | Peak waiting pool clients |
| --- | --- | --- | --- | --- |
| 10 | 160 | 9 ms | 0 | 0 |
| 50 | 756 | 9 ms | 0 | 0 |
| 100 | 1,502 | 8 ms | 0 | 10 |
| 200 | 3,007 | 8 ms | 0 | 0 |

The raw local report is
`local-data/performance/performance-2026-12-15T23-07-47.956Z.json` (UTC;
2026-12-16 in Europe/Warsaw). All configured thresholds passed. Pool waiting at
the 100-user boundary is reported rather than inferred to be zero.

This benchmark excludes agents, running games/bots, workspace commands, uploads,
Support Center and background workers. It does not establish production
capacity, external-provider latency or a 24-hour soak result.

## Prepared plugin artifacts

The following archives were built in a new private local staging directory from
plugin source `71c45f1`; each builder verified entries against its source and a
SHA-256 sidecar. They were not published or installed.

| Archive | SHA-256 |
| --- | --- |
| tyravex.language.german-1.2.12.zip | `997617402ec105b030f6267347069d370b50ecb783992e26de28e2b9410cc126` |
| tyravex.support-center-0.4.0-source.zip | `6cdfb0364281a20a7ebd4000a5b628b1baf5880ecd1224b5055145e577e4df25` |
| tyravex.user-last-seen-0.2.0-source.zip | `e6069b2b9f1efc55c6b00051d7bda50b71dc5755f8a9aadf4167b166cea9610f` |
| tyravex.discord-notifications-0.1.0-source.zip | `2ca870744cef19481547ecc7e8678b583835e2a99934bf63c3ed7aad9c44870b` |

Native source archives require reviewed host composition/rebuild. They are not
arbitrary executable Marketplace ZIP installers. Do not overwrite an existing
published version with different bytes. Check release availability separately.

## Remaining acceptance

- Keep production Linux acceptance deferred under the selected local-only scope;
  test every advertised deployment method before claiming its production support.
- Use the local capability matrix to distinguish passed runtime proofs from
  external-provider and untested workload acceptance.
- Observe a final accepted candidate for 24–48 hours.
- Exact preparation-source CI is now green for panel `0b3690f`, agent `7175ab6`
  and handbook `949d6f0`. Review final release identity and matching helper
  artifacts again before publication if runtime source changes.
- Tag, sign and publish only the final accepted release. Current local tests do
  not authorize a false claim that these remaining checks have completed.
