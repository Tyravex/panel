# Panel update executor

The executor runs on the deployment host, separately from the web backend. It
supports installations created by the Tyravex Docker and native installers.
It does not update agents, service containers, Eggs or plugins. Git workspaces
are protected: use a separate deployment directory with no `.git` ancestor.

## Release prerequisites

An installable official GitHub release must contain all three assets:

- `panel-update.zip`
- `panel-manifest.json`
- `panel-manifest.sig` (Ed25519 binary signature)

A GitHub tag alone is insufficient. Existing releases without these assets can
be detected but cannot be installed by this executor.

The additional `panel-release-public.pem` asset contains only the public key.
Verify its SHA-256 SPKI DER fingerprint through a separately trusted channel
before pinning it; never replace the pinned key from a downloaded update.

The manual `Signed panel update package` GitHub workflow packages an exact tag
with successful main CI. Configure a protected `panel-releases` environment with
required reviewers and the secret `PANEL_RELEASE_SIGNING_KEY` (Ed25519 PEM private
key). Keep that key outside the panel and deployment host. Distribute its public
key separately through a trusted channel. The workflow never overwrites existing
assets or creates tags. Package schema 2 binds source/compiled identity, size,
checksum, migration hashes, plugin API and native plugin versions.

Migration manifests may declare LF/CRLF checksum equivalents computed from the
same SQL bytes. Extraction recomputes these variants; arbitrary historical hashes
are rejected. Existing migration records and SQL files are never rewritten.

Set the environment variable `PANEL_RELEASE_PUBLIC_KEY_FINGERPRINT` to the
SHA-256 SPKI DER fingerprint of that key. The signing job checks it before
creating or attaching assets. Restrict the environment to the reviewed main
branch and require a release reviewer.

## Host requirements

Use Node.js 22, access to the deployment's protected files and a retained trusted
panel distribution with backend dependencies installed (`jszip` is required for
extraction). `--runtime-root` points to that distribution. Do not remove it while
the executor uses it. Docker mode requires Docker/Compose and enough space to
build two images while retaining the previous images. Native mode requires the
package manager used during installation. HTTPS downloads use fixed official
release URLs; the UI cannot provide arbitrary source URLs.

Run the host executor under the account that owns the deployment. On Linux Docker
deployments use root or UID 1000 for the shared queue; native deployments use the
native installer's account. On Windows protect deployment directories using NTFS
ACLs: POSIX mode bits do not enforce Windows access restrictions.

Configure and test encrypted full panel backups first. Updates require a free
manual-backup slot and enough storage; they never delete a backup to make room.
Preserve the backup key outside the host. This does not replace off-host backups.

## Register a deployment

Obtain the running version and full commit from `/api/status/build`. Use the
executor from a reviewed distribution, not code provided by an update request.
These are one-time operator commands, not UI input. Replace the placeholders.

```powershell
node D:\TrustedPanel\deployment\updater\cli.cjs configure `
  --directory D:\Tyravex `
  --runtime-root D:\TrustedPanel `
  --public-key-file D:\Keys\panel-release-public.pem `
  --current-version 1.0.0 `
  --current-commit <full-reviewed-commit> `
  --apply-config

node D:\TrustedPanel\deployment\updater\cli.cjs run `
  --config D:\Tyravex\.panel-updater\host.json
```

Linux uses the same flags with absolute POSIX paths and shell continuation `\`.
Omit `--apply-config` to generate proposed connection settings for review first.
Enrollment refuses an existing registration and does not restart the panel.

Docker enrollment creates `compose.updater.yml` and appends it to the protected
`COMPOSE_FILE`. Recreate only backend/frontend after reviewing the change:

```powershell
docker compose --project-directory D:\Tyravex --env-file D:\Tyravex\.env up -d --no-deps backend frontend
```

Native enrollment updates `environment.json`; restart with the existing native
launcher after reviewing it. Keep the executor in a service manager (systemd or a
Windows service wrapper) under the same operator account. `run --once` handles
at most one request and is not a permanent heartbeat. `--control-port` selects
the loopback singleton port at enrollment (default 18182); it exposes no control
API. Multiple deployments need different singleton ports.

A valid signed heartbeat unlocks **System → Updates** according to permissions.
`settings:manage` + `system:manage` permit download/plan; installation also needs
`backup:create` and the operator's password. Prepare and review a plan first.

## Operation and recovery

The shared queue contains authenticated requests, states and a heartbeat. Private
plans, configuration snapshots, previous code/images and the operations log stay
on the host. Do not expose `.panel-updater`, `.env`, `environment.json` or
`compose.updater.yml` through HTTP or Git.

The backend creates and verifies a safety backup before dispatch. The host checks
the plan again, prepares a new release, stops only backend/frontend, applies
approved migrations and starts the candidate. A healthy response must report the
exact target version and commit. Configuration and service data are preserved.
Automatic installation excludes previews, major upgrades and migrations, and
uses the saved scope/window/day/time-zone policy. Automatic download may include
previews if the testing channel is selected.

If health fails before a database change, previous code is restored and checked.
Failed migrations, uncertain command termination or unsafe rollback leave
`RECOVERY_REQUIRED`. No automatic database restore occurs; inspect
`operations.log`, restore the verified backup if necessary and verify the known
current version is healthy. Stop the executor before recovery:

```powershell
node D:\TrustedPanel\deployment\updater\cli.cjs recover `
  --config D:\Tyravex\.panel-updater\host.json `
  --acknowledge-job <exact-job-uuid>
```

If the backend crashed before writing a request, additionally provide
`--failed-operation INSTALL --failed-version <exact-target-version>` from the
panel receipt. This host-only acknowledgement writes a terminal tombstone so the
old job cannot execute later. Recovery checks the known current build's health;
it does not restore data or start services. Resume the executor after recovery
and prepare a new plan for another attempt.

Retain previous releases/images and configuration snapshots until the update and
backup have been verified. This version performs no automatic deletion of old
releases, images or installation receipts.

## Tests

```powershell
node --test deployment/updater/test/*.test.cjs scripts/release/test/*.test.cjs
$env:TYRAVEX_TEST_UPDATER_DOCKER='1'
node --test deployment/updater/test/docker.integration.cjs
pnpm --filter backend test:database:temporary
```

The Docker test uses and removes only its own uniquely named project, images and
volume. Database tests use their own PostgreSQL/Redis. No test installs a release
into an existing panel deployment.
