# Local acceptance — 2026-12-16

The operator selected local validation only. No existing Docker deployment,
running agent, application database or service volume was updated. This record
extends the [preparation evidence](release-readiness-2026-12-16.md); it is not a
stable release announcement or a production-host acceptance certificate.

## Source and CI

| Component | Reviewed source | Exact-source checks |
| --- | --- | --- |
| Panel | `0b3690fb9da342c2e0ec25830e7ef777f9f99f78` | [CI #108 passed](https://github.com/Tyravex/panel/actions/runs/49673769990), all five jobs, including 1,177 frontend tests |
| Agent | `7175ab6a24313bd0491e5470bbe07ec20ff34263` | [CI #25 passed](https://github.com/Tyravex/agent/actions/runs/49673280441) |
| Handbook | `949d6f03d8376a979d2f7eb463f638d497c8fb31` | [Documentation checks passed](https://github.com/Tyravex/docs/actions/runs/49673779094) |

The local follow-up changes only acceptance documentation. It does not change
the tested runtime sources, schema, release version or running deployment.

This acceptance record applies to the source revisions listed above. Subsequent
cleanup, shared-contract relocation and Marketplace changes have their own
build/unit-test evidence; they do not extend these runtime acceptance proofs to
every later commit. See the [shared-contract audit](shared-contracts-2026-12-16.md)
and [Marketplace verification](marketplace-2026-12-16.md).

## Completed local proofs

| Proof | Observed result and limits |
| --- | --- |
| Native installation | The real Windows installer copied sources into its own temporary directory, installed frozen dependencies, built API/frontend, applied 74 migrations only to fresh test PostgreSQL, started its private API/gateway, created a test Owner, accepted login and permanently closed setup. PostgreSQL/Redis used separate random loopback ports. The runtime and its infrastructure were stopped and removed. This does not test native Linux, a public proxy or certificate issuance. |
| Node.js file runtime | Two Go Docker tests passed: install empty environment without Git, reject start without files, upload later after manager reload, start/stop/kill/start, workspace reads/writes, stopped-service backup/restore and changed environment at next start. No Discord/Telegram token or real account was used. |
| Minecraft recovery | Actual Vanilla 26.2 installation recovered from injected preparation failure, refused a nonempty retry volume, preserved a marker, reached `Done` twice and loaded JNA from its executable native directory. The world survived the second start. |
| Minecraft tools | Actual private RCON, zero-player status, a cached test player's whitelist action, rejection of live configuration writes, world clone/delete/activation with backup identifiers, ZIP export and absence of a published RCON port passed. No real player joined the fixture. |
| Minecraft software recovery | Vanilla CHANGE succeeded while leaving the application stopped. An injected publish failure was followed by a verified RESTORE; the preservation marker survived. This does not test changing to every mod/plugin engine. |
| MFA and access | Four disposable PostgreSQL/Redis suites / 18 tests passed: MFA enrollment/recovery, one-use challenges, membership races, database quotas, schedule access and durable task claims. These complement the earlier 23 credential/reset/SFTP tests. |
| Actual SMTP transport | The compiled `PanelMailService` verified a local TLS SMTP server, authenticated, and delivered exactly one fixture message to an in-process loopback sink. A fresh Node child added the repository test CA through `NODE_EXTRA_CA_CERTS`; default TLS verification remained enabled. Disabled mail, absent credentials and a server without STARTTLS were rejected. No external recipient or provider was contacted. |

The Minecraft fixture used a pinned Java image digest already present locally
and a public Mojang artifact with its expected SHA-1 and byte count. Test IDs,
ports, volumes and persisted state belonged only to the tests. The test scripts
removed their own resources after completion.

## Local capability matrix

| Area | Acceptance status |
| --- | --- |
| Windows native panel on loopback | Tested local install/setup/login; public HTTPS and unattended host startup remain deployment-specific |
| Linux containers under Docker Desktop | Real Node.js and Vanilla service tests passed; first-install and update rollback also passed in Linux CI |
| Native production Linux | Not tested on an operator host; deferred under local-only scope |
| Linux ARM64 | Cross-build/ELF checks only; no runtime acceptance |
| Node.js 22 files / workspace / backup | Local lifecycle passed; external bot login not exercised |
| Minecraft Vanilla 26.2 / Java 25 | Local lifecycle/tools/software recovery passed; real player connection and other engines remain separate acceptance |
| SFTP account keys and revocation | Earlier real isolated SFTP transfer/revocation proof passed |
| SMTP and MFA | Local TLS transport and database flows passed separately; external email deliverability is not certified |
| Valheim, other engines and application profiles | Catalog/unit-contract evidence only in this acceptance run; do not mark the entire catalog installable |
| Final-candidate 24–48-hour observation | Not performed; short proofs and API load stages are not a soak test |

## Local evidence files

The untracked logs and public test recipe are in `panel/local-data/`:

- `release-native-acceptance-20261216.log`
- `release-service-acceptance-20261216.log`
- `release-minecraft-acceptance-20261216.log`
- `release-security-acceptance-20261216.log`
- `release-smtp-acceptance-20261216.log`
- `release-smtp-acceptance.cjs` (local TLS sink proof, no persistent service)

No stable tag, matching production artifact publication or 24-hour success is
implied. Review [remaining gates](../releases/v1.0.0-readiness.md) before release.
