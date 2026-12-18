# Historical validation records

These records describe specific implementation changes, dates and local test
environments. They are evidence for their recorded context, not a promise that
the current checkout or another deployment has passed the same checks.

| Record | Scope |
| --- | --- |
| [Notifications and ownership, 2026-12-18](notification-ownership-audit-2026-12-18.md) | Full local tests, sound migration, optional-hook diagnostics and repository boundaries |
| [Performance, 2026-11-22](performance-validation-2026-11-22.md) | Isolated load and datastore verification |
| [Prisma modularization, 2026-11-22](prisma-modularization-validation-2026-11-22.md) | Schema organization and migration checks |
| [Service model cutover](service-model-cutover.md) | Canonical Service/ServiceMember migration and archival behavior |
| [Support Center, 2026-11-22](support-center-validation-2026-11-22.md) | Plugin isolation and lifecycle checks |
| [Workspace, 2026-11-22](workspace-validation-2026-11-22.md) | Module restructuring verification |
| [Service expansion, 2026-12-01](service-expansion-20261201.md) | Runtime features and deployment context |
| [Minecraft controls/cache, 2026-12-02](minecraft-controls-and-cache-20261202.md) | Private controls and observation follow-up |
| [Service permissions, 2026-12-03](service-permissions-20261203.md) | Granular collaborator access |

Keep original outcomes intact when moving a report. A correction should identify
what changed and why rather than silently updating historical counts. Current
commands belong in [testing](../testing/README.md); current operator procedures
belong in the separate [documentation repository](https://github.com/Tyravex/docs).
