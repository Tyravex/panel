# Service diagnostics, controlled recovery and SFTP

Status: implemented and tested locally. **Both agent features are disabled by default. No production SFTP listener has been started.** The approved local activation on 2026-12-01 applied the migrations and enabled agent diagnostics; SFTP and service restart policies remain disabled. See [the activation record](service-expansion-20261201.md#approved-local-activation-on-2026-12-01) for the controlled Discord restart and verified preservation of its files and volume.

## Activation requires a separate deployment decision

1. Apply `20261201030000_service_operations` and `20261201040000_service_sftp` to the panel database after the isolated database suites pass.
2. Deploy the new panel and agent binaries. Build and install the Linux SFTP helper matching the Docker engine architecture.
3. Configure the agent environment and persistent host key below. Configure the matching public SFTP endpoint in the panel. Validate host key fingerprints before exposing the port.
4. Restart the agent to activate the explicitly enabled features. This requires approval to start background processes; migrations require separate approval as well. Enabling SFTP on a public interface also requires deliberate firewall/NAT configuration.

Before migrations, the UI reports that database support is unavailable. Before agent activation, restart settings show the missing capability and SFTP shows an unconfigured endpoint. No listener or automatic restart is enabled merely by importing an Egg or assigning a service.

## Controlled restarts and diagnostics

Set `TYRAVEX_OPERATIONS_ENABLED=true` in the agent process environment. The default is `false`. Agent configuration files remain unchanged.

The agent advertises `service.operations.v1` only when this module is configured. The panel refuses to enable automatic restarts against an agent without this capability. Diagnostics record event type, exit code, OOM status, manual stop, retry number and a bounded error code. Command output, logs, environment values and secrets are excluded from these events.

Restart policies are configured per service in its diagnostic view:

- Disabled by default; desired state is changed by explicit START/RESTART/STOP/KILL requests.
- Maximum 1–10 retry attempts; exponential backoff has separate initial and maximum delay.
- A stable running window resets the attempt budget.
- Manual STOP/KILL and Minecraft console `stop`/`minecraft:stop` suppress automatic recovery. Arbitrary bot console commands are never interpreted as power operations.
- Installation, software changes, pending recovery, disk-limit violations and stale ownership prevent automatic restarts.
- An interrupted attempt is recorded before dispatch. An unknown outcome is not automatically replayed after an agent crash.

Runtime state and its bounded event outbox are persisted under `<services.state_directory>/operations`. Events are delivered idempotently; crash/OOM/start-failure/retry-exhaustion notifications identify the service and link to diagnostics. Old services without a configured policy are observed when the module is active, but this does not enable automatic restarts or change their Docker restart mode.

For explicitly configured policies, the agent replaces Docker's unlimited `unless-stopped` behavior with `--restart=no`. The controller then owns the retry budget. Disabling a policy keeps automatic restarts disabled; it does not restore an unlimited Docker policy. The agent never stops a running service merely because the recorded desired state differs.

## SFTP agent environment

| Variable                | Required value / default                                          |
| ----------------------- | ----------------------------------------------------------------- |
| `TYRAVEX_SFTP_ENABLED`  | `true` to activate; default `false`                               |
| `TYRAVEX_SFTP_LISTEN`   | Explicit IP and port; default `127.0.0.1:2022` when enabled       |
| `TYRAVEX_SFTP_HOST_KEY` | Absolute path to a persistent SSH private host key                |
| `TYRAVEX_SFTP_HELPER`   | Absolute host path to the compiled **Linux** `sftp-helper` binary |

The host key must be a regular file. On Linux, group/other access is rejected. On Windows, store it in a directory restricted to the agent account; Windows ACLs are managed by the operator. Never reuse an account's login key, the node token or the panel encryption key.

Generate a dedicated Ed25519 host key outside the repository, for example on Linux:

```sh
ssh-keygen -t ed25519 -N '' -f /etc/tyravex/sftp_host_ed25519
chmod 600 /etc/tyravex/sftp_host_ed25519
ssh-keygen -lf /etc/tyravex/sftp_host_ed25519.pub -E sha256
```

Build the helper from the agent repository. Match `GOARCH` to the **Docker engine**, which can differ from the host operating system:

```sh
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o /opt/tyravex/sftp-helper ./cmd/sftp-helper
```

On Windows PowerShell, use an absolute Windows output path and process environment variables:

```powershell
$env:CGO_ENABLED = '0'
$env:GOOS = 'linux'
$env:GOARCH = 'amd64'
go build -trimpath -o D:\Tyravex\bin\sftp-helper ./cmd/sftp-helper
```

Do not pass these Linux build variables when building the Windows host agent. An ARM64 Docker engine requires `GOARCH=arm64` for the helper.

The agent runs a short-lived `busybox:1.37` helper container per authenticated session. It mounts exactly one service's named volume and the helper binary, has no network or shell entrypoint, and runs as UID/GID 1000 with a read-only container root, dropped capabilities, process/memory/CPU limits and no-new-privileges. This supports Linux Docker Engine and Windows Docker Desktop: the named volume is accessed inside Docker and is never treated as a Windows host directory.

The container connects only stdin/stdout to the SSH SFTP channel. SSH exec, shell, forwarding, additional channels, chmod/chown, hard links and symbolic-link creation are unavailable.

## Matching panel endpoint

Set `SERVICE_SFTP_ENDPOINTS` in the backend process environment to a JSON object keyed by **node ID**:

```json
{
  "NODE_ID": {
    "enabled": true,
    "host": "sftp.example.com",
    "port": 2022,
    "hostKeyFingerprint": "SHA256:REPLACE_WITH_THE_REAL_43_CHARACTER_FINGERPRINT"
  }
}
```

The illustrative fingerprint is not valid configuration. Supply the actual SHA-256 fingerprint printed by `ssh-keygen`. `host` is a host name or IP without a protocol or path; `port` is the SSH listener's externally reachable port, not the Minecraft/game allocation. TLS is required between agent and panel; loopback HTTP is allowed only for isolated development tests. Existing panel CA verification is reused, and authorization requests never follow redirects.

Do not set the endpoint to enabled until the matching listener/helper/key configuration is ready. Standard Cloudflare HTTP proxying does not proxy SFTP; use a DNS-only record or a separately configured TCP transport. The panel does not create DNS records or open firewall ports here.

## Credentials and service permissions

The service SFTP page creates a random short-lived password; the UI default is 15 minutes and the API accepts 1–60 minutes. The SSH username is the credential ID. Only a SHA-256 hash bound to that ID is stored. The password is returned once and never enters query caches, audit logs, notifications or agent arguments. Privacy mode treats both username and password as secrets.

Use the displayed host-key fingerprint to verify the first client connection. For example:

```sh
sftp -P 2022 CREDENTIAL_ID@sftp.example.com
```

Enter the password interactively. Configure clients for one connection per service. There is one live lease per service, at most five unexpired credentials per service, and one SFTP subsystem per SSH connection.

Required granular permissions are `service:sftp:connect` and `service:sftp:read`; writes additionally require `service:sftp:write`. Sensitive files and archives require `service:files:secrets` and an explicitly requested sensitive-file scope. Each renewal rechecks the account state and current service membership. Owners can revoke any service credential; members can revoke their own while they retain the connect permission.

The agent renews authorization every ten seconds with a five-second timeout. Revocation, lost permission, account deactivation or panel unavailability closes the connection within approximately fifteen seconds; expiry has an independent deadline. A per-service lease prevents parallel helper sessions from bypassing the quota.

Leases remain valid for 25 seconds in the database. After a sudden disconnect, a new connection can therefore be refused for up to 25 seconds while the previous lease expires. This is a conservative overlap guard, not an extension of the credential's expiry or revoked session's access.

## Files, quotas and protected networking

- The visible root is the selected service's Docker volume. It contains no other service volumes or Docker socket.
- Writes require a stopped, installed, prepared service, fresh ownership, matching disk limits and no active installation/software/recovery operation. The session reserves the service against conflicting operations.
- Path traversal, Windows drive/UNC paths and symlink components are rejected; `os.Root` constrains file access to the selected volume.
- Without the separate secret permission, `.env`, SSH/key material, credential/token files, package-manager credentials, `server.properties` (which can contain the private RCON password), archives including `.bak`, database files and logs are unavailable. Directory listings omit these entries.
- `server.properties`, EULA and Tyravex-managed metadata remain protected from SFTP writes even with secret permission. Change Minecraft settings through the panel, which preserves the administrator's network/port allocation.
- Upload writes check the entire volume's usage and reject growth beyond the granted disk budget. All write handles in the session share a lock. Open writers cannot be unlinked or renamed to hide their occupied space from the quota scan. The existing disk monitor continues to cover writes made by the application itself; this is monitored disk enforcement, not a host filesystem quota.

## Validation performed

Unit tests cover bounded backoff, manual stop, recovery/ownership/disk gates, stable-window reset, crash-safe pending attempts, durable state, traversal, secrets, protected files, quota, read-only handles and SSH shell/exec rejection. A real isolated Docker Desktop test used an ephemeral loopback SSH listener and its own named volume to verify upload/read, quota and protected-file rejection, and active-session revocation. Test containers and the test volume were removed. A separate disposable interactive container confirmed actual Docker stdin delivery without shell execution.

The PostgreSQL suite `operations-sftp.database.spec.ts` verifies policy concurrency, no implicit policy creation, event/notification idempotency, hashed credentials, lease exclusion, ACL changes, disabled users and expiry. It runs only with the guarded isolated database harness, never against the panel database.
