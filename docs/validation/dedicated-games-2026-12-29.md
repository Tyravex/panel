# Dedicated game recipes — 2026-12-29

Scope: local Hytale and 7 Days to Die Eggs, panel configuration and authorization,
agent execution recipes, original artwork, translations and user documentation.
Publication is handled separately after validation. Existing deployments, agents
and user services were not restarted during this implementation.

## Ownership and behavior

- `packages/types/src/services/games` owns the shared network and API contracts.
- Backend game configuration and Hytale OAuth live under `services/games`, with
  a separate Nest module. The existing job/session authorization boundary delivers
  short-lived credentials; refresh tokens never enter durable job snapshots.
- Frontend forms and device authorization live under `features/services/games`.
- The agent owns fixed recipes under `internal/games`, separate from generic
  lifecycle orchestration. Catalog data cannot substitute arbitrary commands,
  downloader endpoints, Steam application IDs or runtime images.
- `tyravex-eggs` owns both Egg definitions and the original supplied banners.
  User instructions are in `docs/user/dedicated-games.md` in the documentation
  repository. German strings remain in the language plugin repository.

Hytale requires the service owner's own download and server authorizations.
Shared users cannot attach another account, and ownership transfers do not reuse
the previous owner's grant. Grants and pending device codes are encrypted.
Refresh-token rotation is committed even if subsequent game-session creation
fails. Linux amd64 containers use Java 25; automatic Docker cold restarts are
disabled because a fresh start requires new game-session credentials.

7 Days to Die uses anonymous SteamCMD app 294420. The panel allocates a complete
TCP/UDP port group. Its private Telnet port is not published. Managed settings
preserve unrelated configuration and remove the retired `SaveGameFolder` option.
The console drains the authenticated greeting and handles split TCP frames.
Stop sends the game's shutdown command and waits for exit without an implicit kill.

Epic authentication remains the default. Steam-only is an explicit user choice
with a warning about unavailable EAC/crossplay and potentially different player
identities. No failure silently changes authentication modes.

## Verification

| Check | Result |
| --- | --- |
| Complete backend default suite | 447 suites / 3854 tests PASS |
| Complete frontend suite | 334 files / 1607 tests PASS |
| Hytale PostgreSQL integration | 6 tests PASS on disposable PostgreSQL/Redis |
| Agent tests | Complete Go suite PASS; final game/lifecycle regression PASS |
| Real recipe containers | Hytale extraction boundaries / Java 25 and 7DTD XML / Telnet tests PASS |
| Egg catalog and artwork checks | 183 tests: 181 PASS, 2 existing skips, 0 failures |
| German translation parity | 33 files PASS against the local panel |
| Documentation validation | 80 pages / 270 links PASS |
| Builds | Backend, frontend, Windows/Linux agent and Linux workspace helper PASS |

The official 7 Days to Die public branch installed successfully (approximately
17.1 GB downloaded). V3.5.0 (b16) loaded Navezgane, accepted `listplayers` through
private control and shut down gracefully. The real test used the explicitly
selected Steam-only mode because Epic refused new DeviceId registration with
`OperationWillRetry` / `NoLoginTicket`. World and installed data occupied 16617 MiB.
Only owned test containers and their verified test volume were removed afterward.
No external player connection or console crossplay was tested.

Hytale's actual authenticated download and live player connection remain untested:
they require the owner's entitled account and browser authorization. No passwords
or real account tokens were requested or used during automated tests.

Migration `20261229010000_game_authorization` passed isolated database tests and
was then applied to the authorized local panel database. No seed ran.

## Remaining deployment steps

Release targets are panel `v1.0.0-rc.12`, agent `v0.5.0-rc.2`, German language pack
`1.2.32`, and independent `1.0.0` tags for each new Egg. Deploy matching panel,
agent and workspace-helper builds after publication. Older agents intentionally reject the new
recipes. Existing Steam branches and Hytale channels are not automatically
reinstalled or upgraded when their configuration is saved.

The separate corrected-agent observation previously stopped after three failures.
Its existing counters and evidence were preserved; this recipe validation does
not replace an uninterrupted release observation or establish 1.0.0 readiness.
