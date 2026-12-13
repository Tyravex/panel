# Panel update discovery and policy

This module owns panel release checks. Agent version discovery and deployment
are separate work and are not implemented here.

- `PanelReleasesService` reads the `updates` configuration section and performs
  bounded background checks against fixed official GitHub endpoints. Disabling
  automatic checks preserves manual checks and the cached result. A policy
  channel/pin change aborts obsolete work; generation guards prevent stale writes.
- `release-selection.ts` compares numeric stable, beta.N and rc.N versions and
  reconstructs trusted release links. Stable excludes previews. Testing/pinned
  lookup examines at most the latest 100 releases. Ignored versions suppress
  the availability banner; no operation downgrades an installation.
- `PanelUpdateHistoryService` records check outcomes in the existing audit
  trail and returns a bounded projection. Audit retention applies. This is
  check history, not installation history.
- Shared contracts and validation live in `packages/types/src/panel-updates`.
  Settings reuse password-confirmed, optimistic configuration saves, revision
  history and `settings:read` / `settings:manage` permissions.

`20261213020000_panel_update_settings` extends only the allowed configuration
section names. Applying it is required before saving this section. It does not
enable installation or modify existing settings. Test database application and
the live panel database each require explicit operator authorization.

## Execution boundary

`execution/` owns permissions, compatibility/migration snapshots, encrypted safety
backups, installation locking and signed filesystem requests. The separate host
executor lives in `deployment/updater/`; see its README for registration and
operator recovery. The web backend receives no Docker socket or arbitrary paths,
commands or package URLs. Git workspaces are protected.

Apply `20261213030000_panel_update_installer` before enabling installation. It
extends task constraints and adds an active-update index without starting any
operation. The host verifies Ed25519 signatures, archive contents, deployment
identity, immutable migration checksums and native plugin versions.

Automatic installation is limited to stable patch/minor updates in the saved
IANA time window, without migrations. Major versions, previews and migrations
require a reviewed plan, password and explicit approval. Disconnected executors
keep execution controls unavailable while discovery remains usable.

Separate `UPDATE_*` task states prevent ordinary worker claims and retries.
Unknown outcomes block another installation until verified host-side recovery;
missing acknowledgements never trigger replay. Failed migrations and command
timeouts require operator recovery. Code rollback does not restore databases.
Panel updates leave running service containers outside the deployment operation.

## Verification

Unit/HTTP tests in `test/` cover channel isolation, numeric ordering, pins,
ignored versions, obsolete-response races, manual throttling, background timer
shutdown, unavailable execution, authorization and bounded audit history. The
configuration database suite also covers persistence and revisions for this
section; it runs only against explicitly authorized disposable infrastructure.
Installer tests additionally cover backup-before-dispatch, approval boundaries,
concurrent requests, unknown outcomes, signed packaging and actual isolated
Docker image replacement/rollback with persistent data.
