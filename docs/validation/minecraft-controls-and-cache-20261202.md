# Minecraft controls, presentation and read performance

Approved local follow-up on 2026-12-02. No new migration, seed, public port or Git publication was required.

## Console and private controls

Minecraft console availability now reads the private control configuration instead of assuming that every Minecraft process supports console input. The helper returns only a readiness boolean, never the RCON password. Missing controls disable input and show an authorized setup link or an instruction to contact the owner. Minecraft errors use the Minecraft translation namespace; bot and Minecraft console help are separate.

The operator approved STOP, enabling private controls and START for `cmvkgsu9v0001nwr0nktthmhw`. Both jobs completed. A read-only `list` command returned a real RCON response. Public configuration, MOTD and the persistent volume were preserved. Port 25575 is not published by Docker. The Discord container was not restarted.

The running agent is `local-data/minecraft-fixes-20261202/bin/tyravex-agent.exe`, SHA-256 `90628E407B4783728A4CE634E2253C1C232BD221199BF0E46E630CB7C805E89B`, alongside its matching Linux helper. Agent replacement verified that neither service container changed during the agent restart. SFTP and automatic restart policies remain disabled.

## Configuration and MOTD

Boolean fields have one clickable label containing the checkbox, field name and description. Technical property keys are in the keyboard-accessible information tooltip. Native fields remain disabled when read-only or saving; tooltips remain accessible.

There is one server-list MOTD preview. Untouched forms derive their values from the latest query snapshot. An edited draft retains its original revision for compare-and-swap writes; refresh conflicts are visible. Acknowledged saves are retained only until a newer read arrives. Service, administrative mode, form mode, actor and session changes reset local drafts. Refetch errors remain visible when cached data is displayed.

The actual service file contained `A Minecraft Server` at inspection. This task preserved that value; it did not substitute a different MOTD.

## Non-blocking presentation reads

Player counts have a bounded cache with one pending read per key and a maximum observation age. Cold/stale player and icon reads no longer join the telemetry response. Optional work uses a limited queue; late invalidated results cannot repopulate entries. Presentation briefly polls every two seconds while refreshing, then returns to fifteen seconds. Resource sample age and process observation age remain distinct. A later valid player observation is preserved over older process telemetry.

A stopped Minecraft service returns zero online players from its current inspected process state, without creating a workspace helper for each status poll. Its maximum player count comes from a public cache or is unknown. Configuration/file changes and restores invalidate that cache.

Cold bot identity reads return `PENDING` immediately and fetch credentials/remote metadata in the background. Account, owner, configuration and source isolation and fresh authorization checks remain enforced. Auto source selection still checks `.env` even when a panel token exists, preserving `TOKEN_AMBIGUOUS`. Last successful artwork has a fixed fifteen-minute maximum lifetime. Sixteen physical loads is a hard limit: invalidation, clearing and logical timeouts do not release capacity until the actual load settles. Source/file/configuration saves invalidate frontend metadata and blob queries.

## Verification

- Backend: 340 suites / 2,868 tests passed; TypeScript passed without replacing the live output.
- Frontend: 186 files / 838 tests passed, including draft isolation, Unicode, keyboard help, console gating and pending presentation polling. Production build passed; Vite retains its existing large-chunk advisory.
- Full Go suite and Windows/Linux builds passed. Console regressions verify private setting validation, secret redaction, no writes during readiness reads and no command dispatch while stopped.
- Targeted lint passed without errors. The pre-existing generational-ref cleanup warning remains in `useRuntimeFileQueue.ts`.
- Live checks confirmed both services running, working Minecraft RCON, no published RCON port, unchanged Discord container and preserved Minecraft configuration. Temporary technical sessions were removed.

In a small local sample for two services, card requests took 859 ms, 12 ms and 12 ms. A forced identity request returned `PENDING` in 33 ms and its subsequent ready metadata in 9 ms. These observations describe that sample, not a latency guarantee or a substitute for load testing.
