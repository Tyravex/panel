# Changelog

All notable changes to Tyravex will be documented in this file.

This project intends to follow the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format and use semantic versioning for stable releases where appropriate.

## [Unreleased]

## [1.0.0-rc.13] - 2026-12-29

### Fixed

- Validate dedicated-game metadata types and remove unsafe test mock types caught
  by the backend CI lint gate. Keep Hytale authorization and port allocation
  behavior unchanged.

## [1.0.0-rc.12] - 2026-12-29

### Added

- Hytale and 7 Days to Die catalog recipes, game-specific configuration forms,
  managed port groups and original Egg artwork.
- Owner-bound Hytale browser device authorization for downloads and server
  sessions, encrypted credentials and explicit account profile selection.
- Hytale UDP/SRV DNS support, 7 Days to Die SteamCMD readiness checks, shared
  contracts, audit labels and PL/EN text with German language pack 1.2.32.

### Fixed

- Preserve rotated Hytale refresh credentials when later session creation fails.
- Do not require Git repositories or uploaded projects for dedicated game recipes.
- Publish service ownership before durable command dispatch and publish canary
  heartbeats atomically.

### Validation and limitations

- Backend: 447 suites / 3854 tests; frontend: 334 files / 1607 tests; shared types:
  32 tests. Six Hytale authorization tests passed on disposable PostgreSQL/Redis.
- Production builds, agent tests, Egg checks and German translation parity passed.
- A real 7 Days to Die V3.5.0 server installed, loaded its world, accepted a private
  console command and shut down gracefully in explicitly selected Steam-only mode.
  Epic remains the default; Steam-only disables EAC and console crossplay.
- Hytale still requires a live test with the owner's entitled account. The separate
  interrupted agent observation is not counted as a successful soak test.
- Existing agents must be updated to a build advertising the matching game
  capability. Saving a game channel or branch does not reinstall existing services.

## [1.0.0-rc.9] - 2026-12-20

### Added

- Independent Velocity and BungeeCord proxy services with official pinned
  downloads, managed TCP allocations, backend selection and a dedicated workspace.
- Proxy-specific plugin catalogs and application stdin console commands, without
  Minecraft world, EULA or modpack requirements.
- Proxy configuration permissions, tenant-bound backend validation and PL/EN text,
  accompanied by the German language pack 1.2.29.

### Fixed

- Recognize the current BungeeCord bootstrap archive and permit its official
  GitHub release-asset redirect.
- Set forwarding-secret permissions before transferring file ownership, while
  preserving the secret across configuration edits and service restarts.

### Validation and limitations

- Backend: 430 suites and 3726 tests; frontend: 311 files and 1488 tests.
- Agent tests and vet, shared type tests, repository validation and production builds passed.
- Disposable Docker tests verified both official proxy installers, preflight,
  stdin commands, plugin inventory and stop/start cycles.
- Backend forwarding and firewall configuration remain explicit operator steps.
  Updating an installed proxy executable requires a separate software-change workflow.

## [1.0.0-rc.8] - 2026-12-19

### Added

- Installable Minecraft recipes for Paper, Spigot, Purpur, Fabric, Forge and
  NeoForge, with official artifact resolution and explicit game/loader versions.
- Engine-aware Minecraft mod and plugin catalogs, Modrinth pack management and
  local extension inventory with permission checks and reviewed operation plans.
- Shared engine/artifact contracts and initial-install recipe binding, preserving
  the installed engine across service restarts and subsequent software changes.

### Fixed

- Detect NeoForge before Forge when both namespaces occur in the same archive.
- Preserve generated Forge launcher companions and use the matching managed
  argument files for Forge and NeoForge startup.
- Select matching Eggs when changing Minecraft engines and keep administrator
  network allocations outside user-editable installation settings.

### Validation and limitations

- Backend: 426 suites / 3703 tests passed. Frontend: 310 files / 1486 tests passed.
- All six new engines passed isolated installation, readiness, stop and restart
  checks on Minecraft 1.21.1; Spigot also passed with 2 GiB RAM / 4 GiB disk.
- Requires the matching Agent 0.4.5 installation capabilities. The managed Forge
  launcher supports Minecraft 1.17 and newer; not every historical game version
  has been exercised. No new database migration is required for these recipes.
- This remains a release candidate. Publishing source and a tag does not install
  an update or replace the separately reviewed, signed update-package workflow.

## [1.0.0-rc.7] - 2026-12-19

### Added

- Account passkeys and explicit account linking through optional Discord and
  Google native providers, with shared session admission and two-factor checks.
- Administrative login-method settings, profile credential controls, browser
  regressions and an additive account-login-methods database migration.
- Shared authentication contracts and English documentation for configuring
  login providers. External providers remain disabled until configured.

### Changed

- Include reviewed authentication plugin sources in the panel composition and
  native source-package validation. Support Center 0.4.1 adds a missing translated
  owner label while accepting existing 0.4.0 installations.
- Complete PL/EN login, setup and diagnostics labels and update the German
  translation source draft to 1.2.27. This does not publish a new language ZIP
  to the Marketplace.
- Require Node.js 22.12 or newer for the new authentication dependencies.

### Fixed

- Abort obsolete database-view requests and prevent state updates after unmount.
- Remove browser-fixture shutdown timers and exit listeners after completion.
- Update development-only glob/minimatch dependencies and keep the structure
  checks independent of uninstalled frontend dependencies.

### Validation and limitations

- Local regression: 420 backend suites / 3653 tests, 308 frontend suites /
  1469 tests, 65 isolated database suites / 327 tests, and 27 shared-contract tests.
- Agent tests, static analysis, isolated Docker console/SFTP/file installation
  and panel update/rollback checks passed. Dependency audits reported no known
  advisories in the checked lockfile.
- This remains a release candidate. Repository-wide lint, long-running workload
  validation and acceptance with real external-provider credentials remain open.
  Existing Docker deployments are not automatically upgraded by publication.

## Earlier release preparation

### Preparing stable 1.0.0

- Add confirmed email changes, scoped and expiring account API keys, account SSH
  keys for SFTP, and account activity and session controls.
- Add the optional, reviewed Discord Notifications native plugin with its own
  translations, encrypted webhook destinations, templates and delivery history.
- Compact desktop layouts and shared controls while preserving mobile touch
  targets. Add the collapsible icon sidebar, route-aware submenu expansion and
  account navigation pinned at the bottom.
- Recognize account credentials in selective/full reset, preserve credentials
  with retained accounts and invalidate pending email confirmations.
- Record [1.0.0 acceptance gates](docs/releases/v1.0.0-readiness.md) and
  [draft release notes](docs/releases/v1.0.0.md). This entry does not announce a
  stable release or certify an existing deployment.

### Release preparation

- Preserve the historical `v1.0.0-rc.1` preparation record. No stable release is declared.
- Recognize clean RC build identities separately from stable and development.
- Keep RC tags out of stable update recommendations and allow the later stable
  version to supersede its release candidate.
- Record candidate source revisions, validated scope, known limitations and
  publication/stable-release gates in the [RC preparation notes](docs/releases/v1.0.0-rc.1.md).

### Included development work

- Canonical services, granular collaborator permissions and separate Go agent.
- Supported service installation, files, console, runtime controls, schedules,
  backups, Minecraft tools and network/domain administration.
- Reviewed plugin composition, Eggs, artwork, personalization and account/system settings.
- First-run setup, guarded reset/recovery and English documentation.
- Correct CI pnpm version selection, isolated test JWT secrets and PostgreSQL
  backup client selection for explicit local database containers.

Publication date, final source revisions and release links will be recorded only
after the candidate is accepted and actually published.
