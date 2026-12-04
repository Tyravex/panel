# Service software and workspace profiles

Service presentation is selected by workload and detected software. Global panel themes remain separate. Minecraft has Vanilla, plugin, modded and custom variants; Discord, Telegram and other games keep their own profiles. Navigation orientation and resource visibility remain user preferences.

The owner opens **Service → Configuration → Software & installation**. Administrators open the same section from the administrative service details. The `/admin/services/:id/software` workflow requires `service:software:manage:any`; clean installations additionally require `service:software:reset:any`. Service membership and temporary support access do not grant these operations.

## Operations

| Action | Data behavior | Startup |
| --- | --- | --- |
| Change | Replace supported managed Minecraft artifacts; retain worlds and configuration | Optional, disabled by default |
| Reinstall | Rebuild the selected managed runtime or application dependencies; retain application files | Optional, disabled by default |
| Clean installation | Replace all service volume data after a verified snapshot | Optional; empty uploaded-file environments remain stopped |
| Restore | Restore the complete previous volume and software recipe; keep current node resource and port assignments | Optional, disabled by default |
| Custom software | Declare the current Minecraft JAR without replacing it | Remains stopped |

Preview creates an immutable plan valid for ten minutes. Confirmation binds the actor, service revision, node and plan. A changed configuration, completed file mutation, disabled Egg or competing operation invalidates execution. Secrets are sent only in encrypted workspace arguments, never in the public plan, history or command line.

Every file-changing operation first stops the application, creates a **full volume** snapshot, and verifies the archive. These snapshots include dependencies and files outside the project directory. They count toward the existing five-backup limit. A full backup cannot be restored through the ordinary project-only backup endpoint. Remove unneeded snapshots explicitly when the limit is reached.

Vanilla, Paper and Fabric have managed adapters. Paper pins a stable build, size and SHA-256 from its official API. Fabric pins both loader and installer; its launcher comes from the official HTTPS endpoint and the agent computes the downloaded checksum. Unsupported engines remain visible but cannot be installed automatically. Forge and NeoForge script-based launches require a future adapter. Mod/plugin installation is a separate feature.

Preserving Paper data while switching away from Paper, or removing a mod loader, is blocked because world layouts or content may be incompatible. Changing game versions displays a warning; downgrading a JAR alone does not restore a world. Use a full snapshot for rollback.

## Recovery and detection

The agent persists a private software journal before modifying files. Repeated completed requests return the recorded result. Unfinished requests never replay automatically. Disconnects retain an UNKNOWN operation and prevent conflicting mutations. Use **Detect engine / check operation result** to reconcile the journal after reconnecting.

Requests still in SENT have not received their private plan from the delivery endpoint. Startup recovery and delivery failures can close these requests without replaying them; a new preview is required. Claimed requests remain reserved until their outcome is confirmed. An interrupted agent journal exposes its verified backup for recovery after reconnecting.

Failures after file mutation retain a recovery lock. Restore the operation snapshot from the software history. A restore creates and verifies another snapshot of the current state before replacing files. Successful recovery clears the corresponding reservation. Existing services are never changed by applying the additive database migration.

JAR inspection reads ZIP metadata and checksums without executing the file. Results are cached by source revision and invalidated by file operations. Manual detection forces a fresh scan. Detection is advisory; declared/custom software does not receive an unrequested engine replacement.

New agents advertise `service.software.v1`. Old agents keep ordinary service controls but the new software actions stay unavailable. Deploy both the agent executable and matching Linux workspace helper, then reconnect the agent.
