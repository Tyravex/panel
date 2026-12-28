# Repository and file ownership

Panel ownership and structure were checked locally on 2026-12-28. The separate
agent domain inventory below retains its earlier 2026-12-13 context. This describes
implemented ownership rather than proposed empty folders.

| Repository | Ownership |
| --- | --- |
| panel | React frontend, NestJS API, generic plugin host, shared contracts, migrations, setup/deployment tools |
| agent | Go node agent and Linux workload/file/SFTP helpers |
| tyravex-eggs | Workload manifests, profiles and their artwork |
| tyravex-plugins | Plugin manifests, translations, palettes and reviewed native sources |
| docs | Canonical English documentation, navigation, search and reviewed source-version metadata |

## Panel

- apps/frontend/src/app: bootstrap/routing/providers; pages: route composition.
- features: domain APIs, hooks and components; widgets/layouts: larger compositions.
- shared: generic controls, API, i18n and utilities. PL/EN are built in; German resources belong to the language plugin.
- shared/session/model: authoritative authenticated identity and session generation;
  app/store retains a compatibility re-export for reviewed plugin consumers.
- apps/backend/src/modules: domain controllers, services and tests; nodes owns authenticated transport, jobs coordinates service commands.
- apps/backend/prisma/models: modular schema; migrations remain ordered SQL history.
- packages/types/src: shared domain and generic SDK contracts grouped by ownership.
- deployment and scripts/installation: first installation, native/Compose operation and operator recovery.
- plugins: reviewed native-source composition lock and generated host bindings.
- docs/architecture and validation reports: code-local rules and historical evidence. Operational guide paths forward to the separate documentation repository.

Node/region/software route pages compose feature views and hooks. Administrative
node network composition belongs to `features/admin-network`, rather than the DNS
domain. The service workspace broker delegates authorization, dispatch and agent
results to local modules while sharing one journal, transport and pending state.

## Agent

Current internal domains include app, buildinfo, command, config, heartbeat, installation, minecraft, ownership, runtime, server, serviceops, sftp, software, steamcmd, transport and workspacefs. These are actual modules, not planned protocol/executor placeholders.

Keep one owner for each domain. Add subfolders when existing behavior justifies them; do not move agent or canonical plugin authoring sources into the panel workspace.
