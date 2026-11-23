# Service execution v2 deployment

This change supports outbound-only Node.js/npm/pnpm and Python/pip services, using uploaded files, an application profile or an optional public Git source. Deployment actions and migrations require explicit authorization.

## Deployment order

1. Review and apply `20261115030000_service_git_project`. It adds four nullable project fields and START/STOP job enum values; no existing service data is deleted.
2. Deploy backend/shared types and frontend together. Keep the backend dispatcher disabled until ready: `SERVICE_AGENT_COMMANDS_ENABLED=false`.
3. Deploy the Agent from the sibling repository with Linux Docker Engine or Windows Docker Desktop in Linux-container mode. Configure HTTPS/WSS to the Panel, a valid node identity and `services.enabled: true` with an absolute persistent state directory. See the Agent `docs/service-execution.md` for the full configuration and recovery policy.
4. Set `SERVICE_AGENT_COMMANDS_ENABLED=true` and restart the backend through the normal deployment procedure. No Redis worker flag is required for this service coordinator; legacy Server workers remain separate.
5. Import/review an Egg, create a draft service with an owner/node/resource limits, select the Egg, choose own files, an application profile or optional public Git, provide project data and enter declared variables in the service environment editor. Refresh installation readiness before queueing.

The Agent must advertise install v2, secure environment delivery and monitored storage capabilities. Assignment to a node is checked against current ownership snapshots, and long installations are cancelled when that authorization expires or is revoked. Install jobs become COMPLETED only after the Agent reports success. Startup observation checks that the container process remains running; application-specific login/database readiness still needs an actual test.

## Application catalog

The official application index is `applications.json` in `tyravex-eggs`. Authoring entries are separated under `profiles/bots/<platform>/`. The repository check validates the index, preview status and exact equality between installable profiles and embedded Egg definitions. CaseWise has been retired from the repository and is not a catalog option. Existing database records and service data are preserved until explicitly cleaned up.

The Node.js Egg version 1.2.0 contains a Dynamica profile. It uses the real `TOKEN` and `POSTGRES_URL` declarations from upstream code, with a pnpm installer and a Node entrypoint. An existing initialized PostgreSQL database is required. No application database is created or migrated automatically. The optional HTTP API on port 3000 is not published by the outbound-only executor. Actual Discord login and database connectivity need a live smoke test.

From `apps/backend`, validate the profile without network, database or Docker access:

```powershell
node scripts/check-service-egg.cjs D:/GitHub/Tyravex/tyravex-eggs/eggs/bots/discord-nodejs/egg.json dynamica
```

The other requested applications are discoverable as PREVIEW entries with concrete installer requirements. They cannot be selected for installation from the catalog until a compatible, approved Egg/profile exists and their catalog status is INSTALLABLE. A generic runtime alone does not establish application support.

## Recommended database module

Manage MongoDB instances as separate infrastructure services. Bind an application service to a named database and a dedicated limited-privilege account through an explicit database attachment. Keep instance management, database creation, user grants, backup/restore and attachment permissions separate. Deliver the generated connection string through the existing encrypted environment path, use private networking, and require deliberate handling of detach/delete so removing a bot does not delete its database. Do not infer database lifecycle from a generic Egg or silently provision MongoDB during bot installation.

## Permissions and recovery

Readiness/history use `service:read:any`, installation uses `service:install:any`, and administrative start/stop/restart use `service:manage:any`. Environment changes retain `service:manage:any`. Secret values never appear in readiness, job snapshots or the local state store.

The coordinator sends at most one command per connected node at a time. Installation v2 has a 16-minute response deadline and the Agent a 15-minute execution deadline. Legacy command deadlines remain unchanged. SENT/ACCEPTED commands become UNKNOWN after connection loss or backend recovery and are never resent automatically. `AGENT_OUTCOME_UNKNOWN` leaves the job active until an operator checks the actual container and reconciles the outcome; there is no automatic destructive reset.

Administrators with `service:install:any` can cancel an unsent installation from the service installation page (`POST /admin/services/:id/jobs/:jobId/cancel`). Eligibility requires INSTALL in PENDING/QUEUED, no legacy server/queue binding, and no command beyond PREPARED or carrying send/session evidence. Preparation locks the Job row; cancellation retires PREPARED commands with a compare-and-set that competes with the transport send claim. If dispatch wins, cancellation rolls back. If cancellation wins, the Job becomes CANCELLED and no new install command may be prepared. History and service data are retained, the action is audited, and an INSTALLING marker is returned to DRAFT only for this proven-unsent case. SENT/ACCEPTED/UNKNOWN jobs remain protected.

Volume usage is monitored every five seconds and the service is stopped on excess or failed measurement. This permits temporary overshoot and is not a hard disk quota. Existing partial volumes and unknown containers are preserved. Java/game-server installation and inbound networking are outside this first execution contract.

## Local verified TLS and prepared test service

The backend can expose an additional HTTPS/WSS listener with `AGENT_TLS_CERT_FILE`, `AGENT_TLS_KEY_FILE`, `AGENT_TLS_HOST` (default `127.0.0.1`) and `AGENT_TLS_PORT` (default `8443`). The browser API remains on its existing HTTP port. Agent WebSocket connections move to the verified HTTPS listener when configured. Certificate read or listener failures stop startup; they do not downgrade Agent transport.

For local development, the Agent repository provides `go run ./cmd/tyravex-local-cert --out <directory>` to generate a 90-day localhost certificate, private server key and CA certificate. It refuses to overwrite existing TLS files and does not change system trust. Configure `panel.ca_file` in the Agent to trust this explicit CA; hostname and certificate-chain verification remain enabled. Keep all generated files ignored by Git and renew them before expiry. Remote Linux nodes require certificates valid for the actual Panel host, not the localhost development certificate.

The local Agent runs as Windows Test Node with service execution enabled. The pnpm extension requires replacing the older running binary with the newly built Agent. The capability gate prevents dispatch to the older binary. Previously prepared test records are not deleted by repository/catalog changes.

## Owner-managed variables before installation

The user configuration page includes the same write-only environment form as the administrative page. `GET /services/:id/environment` returns declared variable names/required/secret flags, configured names, missing names and edit eligibility; no stored value or ciphertext is returned. `PATCH /services/:id/environment` accepts only declared replacements or explicit null removals. Ownership is checked under the Service row lock, and writes are refused outside DRAFT/FAILED or while an installation is active. Ordinary service owners do not need administrative permissions.

Unchanged fields preserve their stored values. Unsaved edits, loading and pending saves block the installation action until changes are saved or discarded. After a successful save, the form reloads metadata and the page refreshes installation readiness. The API continues to enforce ownership and active-job locks even if UI state becomes stale. No migration is required for this owner workflow.

## Dedicated user configuration page

The service header links to `/services/:id/configuration`. The overview keeps status, readiness and installation actions; editing forms live on the dedicated page. The configuration page contains source selection, own-file upload, optional public Git, approved Egg profile/runtime choices, write-only variables and an allocation summary. Returning with unsaved changes requires confirmation.

`GET/PATCH /services/:id/configuration` require service ownership. The update DTO permits source type, project URL/ref/subdirectory, compatible approved Egg assignment, profile/runtime selection and the expected update timestamp. Node, resource limits, ownership and image strings cannot be submitted by owners. Save rechecks ownership under the Service row lock, preserves assigned resources (including unset limits), and refuses active jobs, non-DRAFT state and stale revisions. Git metadata is resolved before locking and stored as an immutable commit. Changing only a runtime option does not re-resolve the project ref.

Secrets remain on the separate owner-scoped environment endpoint and can also be edited in FAILED before a new installation starts. Secret-only saves can advance the source form revision without dropping local source edits; concurrent external source changes retain the original revision so the backend detects conflicts. Configuration changes never automatically install or start a service.

## Application presets and Egg assignment

The shared Egg selector searches available environments and application names, filters by service category, and links administrators to repository import. Only approved, enabled Eggs from enabled repositories are assignable. Owners can replace an Egg in DRAFT through the configuration page without changing their assigned node or resource limits. Replacing an Egg clears its previous source, selection and encrypted variables. The older owner assignment endpoint now uses the same active-installation guard and resets old configuration.

Profiles may contain `application` metadata (description, author, upstream version/ref, public repository, project directory and requirements) and their own `variables`. Profile variables replace generic Egg declarations, including an intentionally empty list. Environment metadata, allowed writes, readiness and installation snapshots all use the effective profile declarations. Changing the effective saved profile clears stored variables; reselecting the same effective default or changing only the runtime does not clear them.

The application picker is shared by administrative and owner configuration forms. Applying the application source fills editable Git fields without downloading or starting anything. Saving resolves and pins a commit through the existing Git resolver. Source and variable forms block simultaneous editing, and a saved Egg/profile change reloads variable declarations before allowing new secrets.

`tyravex.discord.nodejs` 1.2.0 includes the Dynamica application profile. Authoring data lives in `profiles/bots/discord/dynamica.json`, embedded in the Egg manifest for existing registry distribution. Import that manifest through the Panel file importer for local testing; official repository synchronization sees it after publication. New imports require approval and enabling.

From `apps/backend`, validate this profile without database, network or Docker operations:

```powershell
node scripts/check-service-egg.cjs D:/GitHub/Tyravex/tyravex-eggs/eggs/bots/discord-nodejs/egg.json dynamica
```

This validates the v2 descriptor and effective variable names, not a successful Discord login or database connection. No migration is needed for profile metadata. Additional applications requiring configuration files, native libraries, interactive setup, compiled artifacts or inbound ports must have those installer features implemented before publication as usable presets. Own-file upload is implemented separately from the Git source, as described below.

## Local catalog preview and pnpm deployment

`GET /eggs/applications` is authenticated and read-only. The default source is the official repository pinned to a Git commit, cached for one minute. An optional absolute `EGG_APPLICATION_CATALOG_FILE` path is accepted only when NODE_ENV is development. Local file previews are bounded to 1 MiB and validated identically to remote data. This local setting is configured in the ignored development environment so the catalog can be inspected before publication.

In the service configuration or administrative editor, expand the application catalog to search/filter Discord, Twitch and TeamSpeak applications. Only an imported, enabled, approved Egg containing the declared profile and matching the service category can be selected. The source is taken from the approved Egg profile, never from an executable catalog command.

The profile-specific `install` override retains the Egg runtime family and can select pnpm for Node.js. The updated Agent advertises `service.package-manager.pnpm.v1` only with execution configured. Readiness and dispatch both require this capability. The installer pins pnpm 10.10.0 through Corepack, disables project-driven package-manager selection, enforces the lockfile, and stores caches inside the monitored service volume. Runtime starts the selected Node entrypoint. No host package manager or background helper is installed.

## Owner power operations

After installation, the owner overview exposes start, stop and restart. `POST /services/:serviceId/jobs/power` accepts only `{ action: START | STOP | RESTART }`. The actor comes from JWT; ownership is rechecked under the Service row lock, the service must be INSTALLED on a node, and any active operation blocks another request. Owners do not need administrative permissions. Administrative power endpoints retain `service:manage:any`.

Power operations use durable jobs and the existing Agent lifecycle executor. The UI polls the active job and blocks duplicate clicks while a command is being submitted or another operation is active. Job completion confirms execution of the managed process operation, not the application's external API login. No new database migration is required.

## Own files, applications and optional Git

Migration `20261116090000_service_project_sources` adds sourceType and JSON file metadata. FILES is the default; existing configurations with a repository URL are backfilled as GIT. APPLICATION resolves its source from the approved selected profile, not from a client-supplied repository override. Selecting FILES clears Git selection while retaining uploaded project metadata. File metadata also survives an Egg replacement; secrets still do not carry across profiles.

The owner configuration page and administrative service editor expose all three modes. Own-file uploads are available in owner configuration and `/admin/services/:id/files`. Choose individual files or a project folder; its outer directory is stripped. .git, node_modules and .venv are excluded. ZIP archives are not extracted. Limits are 512 files, 8 MiB per file and 32 MiB in total. Files with the same path are replaced explicitly; removal requires confirmation.

Project files are stored privately under SERVICE_PROJECT_FILES_DIRECTORY (default: local-data/service-projects below the backend working directory). Keep this directory persistent, excluded from Git and separate from public/static content. JSON metadata stores normalized paths, sizes and SHA-256 values; file content is never placed in job snapshots or command messages. Uploads require the current service revision, an owned draft or installed service (or service:manage:any for administrators), the FILES source and no active job. Path traversal, case collisions, reserved Windows names, symlinks and file/directory collisions are rejected. Unreferenced blobs are pruned under the Service lock before a new mutation.

Application start readiness requires package.json for Node.js, the start script for npm-start, the configured entrypoint (or a Node build script that produces it), and pnpm-lock.yaml for pnpm. Python requires its configured entrypoint; requirements.txt is optional. Git-specific blockers are emitted only in GIT mode. An offline node is not reported as lacking installer capabilities; capabilities are checked after connection.

Uploaded projects retain installation formatVersion 2 with a discriminated project `{ kind: files, bundleId, sha256, fileCount, totalBytes, subdirectory: . }`. The Agent advertises the separate service.project-files.v1 capability; readiness and dispatch block older agents. Project delivery uses verified HTTPS and a node token bound to a currently active installation command, session, service, node, Egg and immutable file revision. Every file and the sorted manifest digest are verified again by the Agent before Docker operations.

The Agent stages verified files in a private temporary directory, mounts only that generated directory read-only in a scoped initialization container, copies into the new service volume and assigns ownership to the runtime user. The temporary directory is removed afterward. The helper receives no arbitrary host paths from an Egg or request. Own-file installation does not clone Git or pull the Git helper image. Dependency installation, monitored storage and start/stop continue through the same managed executor.

The opt-in Agent test `TYRAVEX_PROJECT_FILES_SMOKE=1 go test ./internal/installation -run TestFilesDockerSmoke -v` installs two real Node.js files without Git, checks the running project, exercises stop/start, and removes only its label-verified test container and volume. This smoke test passed locally; it does not assert an external bot login or database connection.


## Environment installation and deferred project upload

`service.environment-only.v1` separates environment installation from application startup. Installation accepts an empty FILES descriptor, verifies its empty SHA-256 manifest, creates the persistent project directory and runtime container, and completes with the application stopped. Required allocated resources, approved Egg, configured variables and node connectivity remain installation requirements. Dependency installation is deferred to the first start. Git and application presets can still populate their project during installation.

Owners can stage uploads, replacements and removals both in DRAFT and INSTALLED when there is no active operation. Editing files never starts or interrupts a process. Changes apply on the next explicit start or restart; the UI explains this and reports separate start blockers. START/RESTART jobs capture the current immutable project descriptor and non-secret runtime configuration under the Service lock; STOP remains available without project files. File and encrypted-environment delivery are bound to the matching active command operation, current authenticated node session, Egg and snapshot revision.

The Agent compares the start recipe against its installed allocation and Egg, stops the owned container, validates destination paths against symlinks and applies only explicitly managed uploaded paths. Runtime-generated data and the persistent volume remain. Changed sources trigger dependency preparation; unchanged sources reuse dependencies. A new runtime container receives the current environment through a private temporary file, then startup is observed for early process exit. Dependency failure leaves the application stopped and does not mark installation as failed. Disk monitoring also cancels dependency preparation on limit violations. Source recipes and runtime allocations still require the existing explicit installation/configuration workflow.

The opt-in Docker smoke test covers an empty installation, rejected empty start, Agent state reload, later file upload, dependency preparation, observed application startup and a subsequent stop/start. It uses no external credentials and removes only its label-verified test container and volume.
