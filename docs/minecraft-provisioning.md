# Minecraft Vanilla services

## Administrator workflow

1. Open Eggs Marketplace and add Minecraft Java Vanilla 1.1.0 from the official repository, then enable it or use Add and make available when authorized.
2. Create a service in the game-server category, select the Vanilla Egg, assign a node and owner, and review resource limits. Selecting the Egg suggests 2048 MiB memory, 100 percent CPU and 4096 MiB disk.
3. Saving opens the service's Minecraft configuration page. Choose an official version, a node TCP port and explicitly accept the linked Minecraft EULA. No version or EULA consent is preselected.
4. Save the configuration, then open Installation and start installation. Installation prepares a stopped environment. Start the service separately and follow its console logs while the world initializes.

Owners can configure their assigned Minecraft service through its existing configuration page. Administrative configuration is a separate page and endpoint protected by service permissions.

## Implementation

- The official v2 registry is fetched at the same Git commit as the v1 catalog. Only the known Vanilla recipe is adapted into an executable Minecraft catalog. Arbitrary v2 lifecycle commands remain unsupported.
- Mojang metadata supplies the immutable JAR URL, SHA-1, size and required Java major. Egg version channels and allowlists constrain selection. The adapter currently offers Temurin Java 8, 17, 21 and 25; a release requiring an unavailable runtime is rejected before saving.
- The previously applied Minecraft migration stores a pinned configuration, EULA evidence and a unique node-scoped TCP allocation. Configuration saves serialize against service operations and reject installed services, stale revisions and unavailable Eggs.
- Installation and configured-start snapshots include the pinned artifact, reserved host port and EULA consent. Panel and agent validate the descriptor. Both readiness and dispatch require `service.minecraft.v1`.
- The agent downloads and verifies the JAR in a confined service volume, writes initial EULA/server properties only after consent, and creates a stopped Java container. Its internal port is 25565; only the reserved public TCP port is published.
- The JVM runs as user 1000 with a 75-percent heap ceiling and existing container resource, process, filesystem and log limits. Minecraft uses a 60-second graceful stop timeout; force kill remains a separate action.
- Minecraft files, world data and properties live under the existing service workspace, so file management and backup workflows use the same persistent data. Disk enforcement retains the existing monitored-stop policy.

Changing a node or Egg before installation clears an existing Minecraft configuration and allocation. Changing an installed game version or port requires a separate reinstall/migration workflow; this configuration form does not overwrite an installed world. Ports used outside the panel can still conflict at runtime; reserving a database allocation does not reconfigure the host firewall or router.

## Interrupted installation recovery

Service volume mounts disable image-to-volume initialization (`volume-nocopy`).
Otherwise, Docker can reset the ownership of a still-empty volume when the next
helper image mounts it, preventing the unprivileged installer from creating its
project directory.

An interrupted Minecraft installation can reuse its volume only when the Agent
has an unfinished state with the same configuration fingerprint, the volume's
labels match both service and node, no container uses the volume, and a read-only
inspection confirms that it has no entries. Unknown resources, files, directories,
changed configurations and completed installations require explicit reconciliation.
The recovery path never removes an existing volume.

The Agent reports a bounded public failure code for preparation, download,
ownership and recovery errors. Panel job history maps only recognized codes to
PL/EN messages; raw persisted errors and Docker output remain private. Owner
history requires ownership, while administrative history uses service permissions.

## Validation

Tests cover v2 adaptation, snapshot validation, ownership, EULA consent, revision/operation locks, Java execution arguments and port publication. A production Minecraft instance requires a user-selected version, explicit EULA consent and installation through the panel.

The opt-in Agent test `TestMinecraftDockerRecovery` also interrupts preparation,
checks preservation of a sentinel file, retries an empty owned volume, downloads
and verifies the pinned official server JAR, and confirms that the resulting
container remains stopped. It removes only its uniquely labeled test resources.

With `TYRAVEX_MINECRAFT_NATIVE_TEST=1`, this opt-in test additionally starts the
disposable server twice, waits for `Done`, verifies that JNA maps its library from
`/run/tyravex-native`, and checks that the existing test world survives runtime
container replacement. The test port binds only to loopback. This proof passed
with Vanilla 26.2 and Java 25 on Windows Docker Desktop.

## Native runtime libraries

Minecraft containers have a separate 64 MiB executable tmpfs at
`/run/tyravex-native`, owned by UID/GID 1000 with mode 0700. JNA and Netty use this
directory through `jna.tmpdir` and `io.netty.native.workdir`; the general `/tmp`
mount retains its existing restrictions. Only Java 24 and newer receive
`--enable-native-access=ALL-UNNAMED`, keeping Java 8/17/21 argument compatibility.
The change takes effect when the configured runtime container is recreated on a
normal start/restart. It does not reinstall the server or replace its data volume.
