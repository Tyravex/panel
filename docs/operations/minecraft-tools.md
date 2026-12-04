# Minecraft Java tools

The Minecraft workspace groups Worlds, Players, Configuration, MOTD & icon,
Software and Diagnostics in its Minecraft submenu. Files & data, Automation and
Settings remain separate groups. Both side and top navigation are supported.
The player counter precedes RAM, CPU and disk statistics.

## Deployment and permissions

Apply `20261128040000_minecraft_tools_permissions` after isolated tests. Deploy
both the agent and its `tyravex-workspace-linux-amd64` helper. Restart the agent
process to advertise `service.minecraft.tools.v1`; existing services need no
reinstallation or automatic startup. Older or disconnected agents produce an
explicit availability message.

Workspace requests share two execution workers and a bounded admission queue of
32 requests. A short burst waits up to eight seconds for a worker before an
unclaimed request is rejected as busy. Queueing never replays an operation, and
expired or cancelled requests do not execute later. The frontend rechecks a
temporary readiness failure after five seconds and refreshes readiness when an
active lifecycle job finishes.

Administrative access requires `service:read:any`. Ordinary configuration and
world operations additionally require `service:manage:any`. Moderation uses
`service:minecraft:moderate:any`; OP/deOP uses `service:minecraft:op:any`; deleting
worlds uses `service:minecraft:worlds:delete:any`. The migration grants these
three permissions only to an existing Owner role. Service owners manage their
own instance. The generic workspace command API rejects Minecraft operations so
these checks cannot be bypassed.

## Worlds

Worlds are discovered by `level.dat` or a pending generation marker. Vanilla,
Paper-style sibling dimensions and custom dimension directories are shown with
their world. Clone and export include grouped dimensions. A newly prepared world
is generated only after activation and startup.

World mutations and exports require a stopped server. The active world cannot
be deleted. Activation and deletion first create and verify a backup of the
project files, available through the existing Backups page. This is a file
backup, not a snapshot of external databases. No world action starts the server.
OP/deOP and world deletion require typed service-name confirmation.

Import uses an unpacked folder uploaded below `/imports` and a new target name;
the source remains intact and existing file upload limits apply. Direct ZIP
import, NBT editing and live multiworld bridges are separate future extensions.
Export produces a ZIP streamed through the authenticated API with revision and
length checks. Exports count toward service disk usage and can be removed in the
file explorer.

Paths cannot escape the project or traverse symlinks. Scans are bounded to
200,000 entries. Writes use revisions and a private agent journal. Clone space
checks respect the disk allocation.

## Players and private controls

Player counts use Minecraft's status protocol inside the service container's
network namespace. A verified stopped instance reports zero; unavailable or
stale data reports an unknown value. Online names are confirmed through RCON and
cross-checked against the status count. Cached profiles, whitelist, bans and
operators remain visible without live presence verification.

Enable controls in Diagnostics while stopped, then start the server. The agent
generates a password in `server.properties` and uses loopback RCON inside the
container namespace. Port 25575 is not published on the host. Forms never return
the password; existing file permissions still govern direct file access.

Stopped servers receive atomic player-list JSON edits. Running servers receive
only whitelist add/remove, ban/pardon, kick and OP/deOP commands. Names and
parameters are validated. Unknown online-mode profiles can be resolved through
Mojang's public API or an explicit UUID; offline UUIDs follow Minecraft rules.
RCON replies remain visible in the server's language, including command refusals.

## Configuration and presentation

Node addresses and published ports are assigned through administrative network
endpoints. Owner network views are read-only, including when the authenticated
owner also has an administrative role. The owner Minecraft setup API accepts
only the existing allocation and never invokes the port allocator. Owners can
still choose permitted subdomains; reserved prefixes remain enforced separately.

After installation, game versions and engines are changed through Software,
using a preview followed by explicit application while stopped. The initial
Minecraft configuration page links to that workflow. Preparing a preview does
not restart the service or apply the selected version.

The editor exposes known properties present in the actual file, preserving
unknown keys and comments. Managed networking, ports and identity settings stay
protected. Unicode uses Java properties escapes. MOTD supports two lines and a
safe legacy-color preview. Changes require a stop and next startup. The game
icon is separate from Tyravex artwork: PNG/JPEG/WebP up to 5 MiB is converted to
a metadata-free 64×64 PNG.

The workspace banner uses the service's own `server-icon.png` first, including
while stopped. Missing or invalid icons fall back to the selected Artwork icon,
the Egg default, then the built-in profile icon. Temporary read failures keep
the last cached valid icon. Saving/removing the icon or completing file-manager
operations invalidates the shared icon query; no extra periodic icon poll runs.

The optional Egg `artwork.icons` gallery is imported as enabled source Artwork
choices with verified SHA-256 references pinned to the repository commit. It is
independent of software profiles. Select an icon under **Minecraft → MOTD and
icon**, inspect the preview, then explicitly apply it while stopped. Selecting a
preview never changes service files. Egg updates do not write `server-icon.png`.

Concurrent edits are rejected. Refresh and load the current configuration
explicitly; unsaved changes prompt before discarding.

## Managed network configuration

The public address and port are assigned by the administrator and enforced by
the existing network API and Docker bindings. The Minecraft container listens on
25565/TCP, even when its public allocation is another port (for example,
25570 -> 25565). A host IP must not be written into `server-ip` in the container.

The agent derives the managed policy from its stored Minecraft installation,
not user workspace arguments. Saving or uploading `server.properties` normalizes
the game port, listen address, disabled public query listener and private RCON
port. It preserves other settings and comments and returns the actual saved
content and digest to the editor. Ordinary replacement preserves the existing
RCON enablement and password; use Minecraft controls to change them.

Copying or renaming a replacement into `server.properties` applies the same
policy before publishing the staged file. Deleting or moving the active file is
rejected. Restore validates the archived configuration before deleting data and
normalizes the restored network, including full-volume software recovery.
Every agent-managed Minecraft start, including restart, normalizes and checks the file
while stopped. Read-only readiness checks do not modify files or block startup
for network values that the start will repair.

These rules prevent accidental configuration drift. User-provided engines and
plugins can write their own files during runtime; Docker's explicit published
ports remain the network boundary. Extra public ports require an administrative
allocation and supported Egg bindings; writing a port into a plugin file does
not publish it. No database migration is required. Deploy the updated agent and
its matching Linux workspace helper together to activate this policy.

## Uncertain outcomes

Lost mutation responses are never replayed automatically. Diagnostics reconciles
terminal outcomes from the private agent journal. Unfinished operations block
further mutations, software changes and startup. Inspect files and backups, then
explicitly acknowledge the review with the service name when necessary.
Acknowledgement binds affected request IDs and writes tombstones so delayed
requests cannot execute afterward. It does not restore data; restore a verified
backup separately when needed.
