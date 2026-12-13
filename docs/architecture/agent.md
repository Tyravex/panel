# Tyravex Go Agent

The canonical agent is the separate [Tyravex/agent](https://github.com/Tyravex/agent) repository. The panel does not contain another TypeScript agent. The [operator handbook](https://github.com/Tyravex/docs/blob/main/agent/index.md) is maintained in the documentation repository.

## Current modules

- cmd entry points build the host agent and matching Linux helpers.
- internal/app owns application wiring; config validates private YAML/environment settings.
- transport owns the authenticated outbound WebSocket lifecycle and heartbeat.
- command owns command coordination; ownership tracks panel-authorized service assignments.
- runtime and installation implement supported Docker service lifecycle and installers.
- workspacefs handles confined file operations; software and minecraft implement their supported contracts.
- serviceops and sftp provide explicitly configured diagnostics/restart policies and SFTP.
- steamcmd owns the SteamCMD workload adapter; server owns the local diagnostic HTTP server.
- buildinfo and heartbeat contain their current supporting code; inspect consumers before retirement.

The local diagnostic API binds to loopback and uses a token separate from the node token. Do not expose it or the Docker socket publicly. Capabilities and helpers must match the installed panel and engine architecture. Unknown mutations are reconciled, not automatically repeated.

Keep code-specific ADRs, registry details and runtime tests in the agent repository. Run the relevant Go tests/vet/build before changes; never infer running-binary capability from a source directory alone.
