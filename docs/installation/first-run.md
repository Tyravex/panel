# First installation and setup

The installer prepares a new deployment outside the source checkout. It never
overwrites an existing deployment directory or resets an existing database.
The browser wizard creates the first Owner only after explicit authorization
with the protected installation code. No default account/password or ordinary
seed is used.

## Prerequisites

- Node.js 22 or newer to open the host configurator.
- For Docker deployments: Docker Engine/Desktop with the Docker Compose v2 plugin, installed separately. Source builds use pnpm 10.32.1 inside Docker.
- For native deployments: pnpm 10.32.1 or Corepack, and existing PostgreSQL/Redis instances. An available Corepack can fetch the pinned manager during the confirmed installation. Native HTTPS with automatic proxy also requires Caddy.
- A local checkout, including reviewed plugin compilation copies. Until official
  release images are published, use the local source build mode.
- An unused absolute deployment directory with an existing parent directory.
- For a public installation: a domain pointing to the host and available TCP
  ports 80/443. HTTPS mode starts Caddy to obtain and renew its certificate.
- For development: a loopback URL and a free port, such as `http://localhost:8080`.

Linux is the production deployment target. Windows Docker Desktop is supported
for local validation. Public HTTP, automatic firewall changes and automatic agent
installation are not part of this installer.

## Browser-based host configuration

For a new installation, launch `install-panel.cmd` on Windows. On Linux, launch
`sh ./install-panel.sh`. These launchers need Node.js 22+ and open a standalone
host configurator at `http://127.0.0.1:18081/host-setup`. Values are entered in
the browser; no generated configuration commands need to be copied into a shell.
The host form starts independently of PostgreSQL, Redis and the panel backend.

The launcher prints a private **host installer code** and its temporary file
path. Enter that code to unlock the form. It authenticates only this local
configuration session. The later panel setup has its own code in the new
deployment's `setup-token` file and backend startup logs.

Choose Docker or native installation, a new installation directory, the public
panel URL, and basic or advanced view. Advanced fields include the HTTP port,
private native backend port, reverse proxy, optional new data directory and
external PostgreSQL/Redis connection details. Docker can create managed
PostgreSQL and Redis; native installation uses operator-provided instances.

Connection tests inspect authentication, readiness, permissions and database
emptiness without modifying application data. If a new checkout has no
connection tools yet, the form reports that the tests are pending. The installer
prepares its isolated dependencies or Docker image and checks connections before migrations.
Public DNS and an existing external TLS proxy remain operator-managed; the
form explicitly reports that requirement. Automatic native HTTPS requires an
available Caddy executable and the required host ports.

**Check the plan** first. Review the redacted destination, ports, services and
actions, then separately confirm the new installation and database migrations.
Only **Apply** creates files, installs/builds dependencies, runs migrations and
starts the selected deployment. Every operation uses a new directory and its
own protected credentials. Native builds copy the actual local sources into
that new directory; they do not compile into the running workspace's backend.

The progress view reads the current outcome; refreshing or losing an HTTP
response never replays Apply. A failure during migrations or startup is treated
as uncertain and requires inspection of the retained deployment. The installer
does not reset a database, clear a directory, install seeds or retry unknown
mutations. Stop/restart launchers generated for native deployments control only
their own authenticated runtime instance, not arbitrary stored process IDs.

The configurator binds to IPv4 loopback, validates Host/Origin, requires its code
for operations, limits request sizes and keeps passwords out of URLs, browser
storage, public responses and progress messages. Configuration and runtime logs
are private files. Close the host configurator after installation; a native
deployment runs independently. On Windows, restrict deployment and token-file
ACLs to the operator.

The command-line workflow below remains available for automated/operator use.

## Shared setup presentation

The host configurator and React setup use one canonical stylesheet:
`apps/frontend/src/features/setup/ui/layout/setup-layout.css`. The host server
serves this exact file as `/setup-layout.css`; the React `SetupLayout` imports it.
Keep the shell, header, content width, cards, fields, actions, language picker,
progress indicators and responsive rules there. Host `styles.css` contains only
its form-specific details, not a second theme or layout definition.

React loading, error and completion screens use the same shell. The authenticated
post-installation checklist uses its embedded variant inside the normal panel,
so it shares the content layout without duplicating the panel navbar and footer.

For maintainers, the opt-in `scripts/installation/configurator/test/isolated-smoke.cjs`
test requires `TYRAVEX_TEST_HOST_ACTIVE=1`. It creates temporary PostgreSQL/Redis
containers on random loopback ports, builds a separate native runtime, applies
migrations only to its own database and verifies Owner login and the closed
setup. It stops its own authenticated runtime and removes only its own test
resources. It must never be pointed at an existing deployment or database.

The companion `scripts/installation/configurator/test/isolated-docker-bind-smoke.cjs`
test requires `TYRAVEX_TEST_HOST_BIND_ACTIVE=1`. It builds its own Docker image
tags and verifies a new bind directory, container-user write access, migrations
and Owner login in a separate Compose project. It removes only that project's
containers, volumes, images and temporary files.

## Review before applying from the command line

From the checkout, a command without `--apply` only prints a plan:

```sh
node scripts/installation/install.cjs --directory /opt/tyravex --url https://panel.example.com
```

Applying creates protected configuration, builds images, starts the selected
infrastructure, checks that the database is empty, runs bundled Prisma migrations
and starts the minimal setup server. This is a deployment and database operation
and needs the operator's approval:

```sh
node scripts/installation/install.cjs --directory /opt/tyravex --url https://panel.example.com --apply
```

On Windows, choose a new directory outside the checkout:

```powershell
node scripts/installation/install.cjs --directory D:\Tyravex\panel-test --url http://localhost:8080
```

`--apply --prepare-only` creates configuration without running Docker or migrations.
Every deployment gets separate Compose project and local image names. An existing
directory causes an error; rerunning the first installer is not an update procedure.
Failed operations retain configuration for diagnosis.

## Basic and advanced installation

Basic is the default (`--mode basic`). It derives transport from the panel URL:
public HTTPS uses managed Caddy; loopback HTTP remains a development installation.
Basic mode does not accept proxy overrides or external database credentials.

Advanced mode exposes operator configuration before deployment. For an existing
TLS reverse proxy on the same host:

```sh
node scripts/installation/install.cjs --directory /opt/tyravex --url https://panel.example.com --mode advanced --proxy external --proxy-http-port 18080
```

The frontend listens only on `127.0.0.1:18080`; no Caddy service or public backend
port is added. Configure the existing proxy to forward the complete public origin,
including `/api/` and `/socket.io/`, to that frontend. It must terminate valid TLS
and support WebSocket upgrades. For example, an existing host Caddy can use
`reverse_proxy 127.0.0.1:18080` in its HTTPS domain block. DNS, certificate renewal
and the existing proxy remain the operator's responsibility. A proxy in a different
container cannot reach the host's loopback binding through its own `127.0.0.1`;
this option requires deliberate access to the host loopback transport.

`--mode advanced --proxy automatic` keeps automatic Caddy. Neither mode publishes
PostgreSQL, Redis or the backend. The browser displays the actual deployment
mode and instructions; it cannot reconfigure host ports or start a proxy. Supported
trusted-proxy settings accept explicit immediate proxy IP addresses only; do not
replace them with wildcard trust, hop counts or unreviewed forwarded client headers.

## Host readiness report

Every plan reports whitelisted Docker client/server and Compose versions, host
and engine architecture, free disk space, and the required TCP/UDP host ports.
`--check` returns a failing exit status when a prerequisite is unavailable:

```sh
node scripts/installation/install.cjs --directory /opt/tyravex --url https://panel.example.com --check
```

Only a local Linux Docker engine on AMD64 or ARM64 is accepted. At least 1 GiB
free disk is a blocking floor; below 5 GiB is a warning, and source builds may need
considerably more space for dependencies and image layers. The frontend loopback
port is checked in every mode. Automatic Caddy additionally checks TCP 80/443 and
UDP 443. Occupied ports or inability to reserve them under the current operator's
permissions block automatic apply. Ports can change after the check; DNS, firewall
reachability and certificate issuance still need validation on the target host.
The report contains no environment contents, credentials, Docker error output or
installation codes. `--prepare-only` can prepare files even without a ready daemon.

## External infrastructure and release images

Supply a protected file with `DATABASE_URL` and `REDIS_URL` through
`--mode advanced --external-env /absolute/path/infrastructure.env`. Only these two values are
copied. Unix permissions must be owner-only; credentials must be URL-encoded.
The database must be empty and dedicated to this panel. Tables in any user schema
prevent first installation. Endpoints must be reachable from Docker; `localhost`
inside a container refers to that container, not the host.

Managed PostgreSQL/Redis are omitted in external mode. For published images,
supply both `--backend-image` and `--frontend-image` with reviewed version tags or
digests. The installer does not publish images.

## Browser wizard

The advanced view shows the settings of the running deployment. Its host-launch
help expands in place; it does not navigate to a localhost service that may not
be running. The host configurator is for preparing a new deployment and is not
required to finish creating the Owner account in an existing setup wizard.

Open the displayed `/setup` address. The active first-run backend prints
`Installation code: ...` and its file path in startup logs. With Docker, run
`docker compose logs backend` from the deployment directory, or read the host's
`setup-token` file. Both contain the same code. Keep the logs and file private;
do not send the code in chat or put it in a URL. The browser keeps it in component
memory only and sends it in a dedicated request header.

This panel code is separate from the host configurator's `Host installer code`.
An invalid panel code returns HTTP 401. Too many protected setup requests return
HTTP 429 with `Retry-After` and `retryAfterSeconds`. The wizard shows the remaining
wait, disables protected actions during that time and requires an explicit click
to retry. It never submits setup automatically when the countdown ends.

## Starting setup without Docker

The same backend bootstrap prepares the code during native Node.js startup;
there is no Docker dependency in code generation or validation. First prepare
the required PostgreSQL/Redis connections, JWT/encryption keys, writable storage
and reviewed migrations on a dedicated empty database. Applying migrations is a
separate operator action, not an automatic side effect of native startup.

Enable `TYRAVEX_SETUP_ENABLED=true` and start the built backend normally. For
example, from the checkout in PowerShell after those prerequisites are ready:

```powershell
$env:TYRAVEX_SETUP_ENABLED = 'true'
pnpm --filter backend start:prod
```

On Linux, set the same variable in the backend's protected environment/service
configuration. On a fresh database the backend generates a cryptographically
random code, prints it after the setup listener starts, and writes it with Unix
mode 0600 to `storage/setup-token` relative to the backend working directory.
`TYRAVEX_DATA_DIRECTORY` changes the default data directory;
`TYRAVEX_SETUP_TOKEN_FILE` selects an explicit absolute file path. The exact
path is printed alongside the code. Restrict its Windows ACL to the operator.

An existing valid code is reused across unfinished-setup restarts. Invalid files,
unsafe permissions, symlink paths and conflicting configured material are
rejected instead of being silently replaced. No code is generated or printed
when setup is disabled or the database is already initialized. Completing setup
permanently closes the wizard; later backend restarts do not print the code.

## Wizard steps

The English/Polish wizard has five steps:

1. **Environment:** PostgreSQL, migration inventory, Redis, writable data directory,
   runtime, free disk space and HTTPS. Loopback HTTP is marked development-only.
   Advanced details show the actual host-selected proxy mode/port and an operator
   command; the browser never changes host listeners. Downloadable reports use a
   fixed allowlist and omit connection strings, paths, credentials and setup codes.
2. **Owner:** username, email and a confirmed new password; at least 12 characters,
   at most 72 UTF-8 bytes for bcrypt.
3. **Panel:** name, default interface language and default time zone.
4. **Access:** registration disabled by default; new accounts receive User with
   no global administrative grants. Optional SMTP, Owner 2FA and official add-ons
   are unchecked by default. Selecting them records follow-up preferences only.
5. **Review:** save Owner, RBAC, languages/categories, branding, registration and
   the installation marker in one PostgreSQL transaction.

An advisory lock prevents two completion requests from creating two Owners. An
existing account, node, service, initialized RBAC marker or completed installation
blocks setup. Removing the Owner does not reopen installation. Failed writes
roll back the complete transaction, including RBAC initialization.

After completion the same process closes its minimal listener and starts the
normal application. Plugins, workers and agent WebSockets initialize only then.
The browser waits for normal readiness before opening login, then continues to
`/admin/setup/onboarding`. Only that internal login return path is accepted.

## Optional configuration after Owner login

The Owner can return to `/admin/setup/onboarding`, skip sections, or finish the
checklist without installing add-ons. Every endpoint rechecks the active Owner
role in PostgreSQL; ordinary accounts cannot install through this flow.

- **Official add-ons:** choose supported Eggs from the fixed official Eggs index
  and language/theme packages from the fixed official plugin registry. Compatible
  reviewed native plugins included in the panel image are marked separately as
  bundled. Confirm each exact version and SHA-256/fingerprint before installation.
  The web installer cannot download and execute arbitrary native plugin code.
- **Reliable outcomes:** durable per-item receipts, database locking and expiring
  leases prevent concurrent/repeated execution. A lost acknowledgement becomes
  unknown and requires inspection; it is never automatically retried. Individual
  add-on errors do not undo Owner creation or hide other successful results.
- **SMTP:** reuse the mail settings editor, then save an optional host/user-bound
  encrypted password with Owner password confirmation. Verification connects to
  SMTP without sending an email. No delivery occurs merely by choosing the step.
- **Owner 2FA:** explicit password confirmation enables enrollment only. Existing
  account setup confirms the authenticator code and displays recovery codes;
  selecting a preference alone never activates account 2FA or forces other users.

Core setup text uses `setup.*` in the shared EN/PL locale manifests. The German
language plugin owns its DE translation. Plugin display names/descriptions remain
plugin-owned multilingual manifest metadata.

After setup, register a node, configure ports and create a service. PostgreSQL
remains the panel's database provider; service database hosts have their own
separate engine support. The advanced external-database option does not imply a
MySQL/MariaDB replacement for the panel schema.

## Secrets and persistent data

The protected `.env` contains independently generated JWT and encryption keys.
It also contains a dedicated `PANEL_BACKUP_KEY`. Branding, artwork, plugin files
and backup artifacts use paths inside the persistent `panel-data` volume.
The backend exposes no host port or Docker socket. The frontend binds to loopback;
Caddy exposes public HTTPS when selected. Back up PostgreSQL, `panel-data`, `.env`
and deployment configuration together. Losing keys can make secrets unrecoverable.
For an existing encrypted panel backup, use the separate [recovery workflow](restore.md).
Recovery never reruns first installation against a restored database.

Unix directories use mode 0700, configuration/code files mode 0600. On Windows,
restrict directory ACLs to the operator. The code is supplied through protected
deployment environment material, not a host bind mount whose UID/mode differs
between Linux and Docker Desktop. The shared unprivileged backend bootstrap
consumes it into a private 0600 runtime file in its own volume and removes the
temporary material from the application environment. The active setup logs the
code only after its listener starts. It is never included in the built image.

Setup mode is opt-in (`TYRAVEX_SETUP_ENABLED=true`). Existing development installs
keep normal startup. The additive `20261211010000_panel_installation` and
`20261211020000_setup_onboarding` migrations are prepared in source; applying
them to the existing panel database requires a separate decision. The second
stores onboarding receipts/preferences and encrypted SMTP credentials. Do not
seed an empty database before the wizard: initialized RBAC deliberately blocks
first-run takeover.

## Verification

```sh
node --test scripts/installation/test/install.test.cjs scripts/installation/test/readiness.test.cjs scripts/installation/test/recovery.test.cjs
pnpm --filter backend exec jest --runInBand --runTestsByPath src/modules/setup/test/setup-security.spec.ts
pnpm --filter backend test:database:temporary -- --runTestsByPath src/modules/setup/test/setup.database.spec.ts
```

With explicit isolated-test approval, set `TYRAVEX_TEST_COMPOSE_ACTIVE=1` for
`scripts/installation/test/compose.test.cjs`. After building the two task-specific
images, set `TYRAVEX_TEST_SETUP_ACTIVE=1` and run
`node scripts/installation/test/setup-smoke.cjs`. This uses a unique temporary
Compose project on loopback, verifies real setup and Owner login, then removes
only its own containers, volumes and configuration. It never loads application
configuration or connects to the panel database.
