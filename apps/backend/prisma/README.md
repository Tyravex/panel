# Database schema ownership

`schema.prisma` contains only the generator and PostgreSQL datasource. `prisma.config.ts` selects the whole `prisma/` directory. Prisma loads domain files together as one logical schema, generating one client shared through `PrismaModule`.

| Domain file | Responsibility |
| --- | --- |
| `models/identity/users.prisma` | Accounts and account preferences |
| `models/identity/auth.prisma` | Revocable sessions |
| `models/identity/mfa.prisma` | Second-factor configuration and challenges |
| `models/identity/login-methods.prisma` | Passkeys and linked login methods |
| `models/identity/credentials.prisma` | Account API/SSH keys and confirmed email changes |
| `models/identity/rbac.prisma` | Roles, permissions, assignments and default role settings |
| `models/infrastructure/nodes.prisma` | Nodes and observed Agent status |
| `models/infrastructure/agent-updates.prisma` | Node update policy, host worker identity and durable Agent update receipts |
| `models/infrastructure/regions.prisma` | Regions |
| `models/infrastructure/locations.prisma` | Locations |
| `models/infrastructure/ports.prisma` | Port pools, reservations and primary allocations |
| `models/infrastructure/domains.prisma` | DNS policy, domains and node endpoints |
| `models/infrastructure/addresses.prisma` | Multiple node connection addresses |
| `models/services/services.prisma` | Canonical services and categories |
| `models/services/members.prisma` | Service-scoped membership grants |
| `models/services/invitations.prisma` | Service membership invitations |
| `models/services/organization.prisma` | Private per-account service groups, ordering and library preferences |
| `models/services/configuration.prisma` | Installation/environment and Minecraft configuration |
| `models/services/workspace.prisma` | Authenticated workspace operation journal |
| `models/services/schedules.prisma` | Schedules and execution history |
| `models/services/schedule-authors.prisma` | Original schedule actor identity |
| `models/services/databases.prisma` | Database hosts and service database allocations |
| `models/services/database-workspace.prisma` | Database backups, operations, schedules and limits |
| `models/services/operations.prisma` | Service diagnostics and restart policies |
| `models/services/presentation.prisma` | Service card presentation links |
| `models/services/transfers.prisma` | Durable node transfer plans and outcomes |
| `models/services/software.prisma` | Managed software configuration and change history |
| `models/services/sftp.prisma` | Scoped SFTP access and session metadata |
| `models/eggs/eggs.prisma` | Egg versions and provenance |
| `models/eggs/repositories.prisma` | Egg repositories and synchronization metadata |
| `models/eggs/tags.prisma` | Egg tags and assignments |
| `models/plugins/plugins.prisma` | Installed plugin registry and lifecycle metadata |
| `models/plugins/repositories.prisma` | Marketplace plugin repositories |
| `models/plugins/languages.prisma` | Language registry |
| `models/appearance/artwork.prisma` | Artwork assets and assignments |
| `models/appearance/themes.prisma` | Themes and selection defaults |
| `models/appearance/branding.prisma` | Instance name and references to normalized panel logo/icon assets |
| `models/operations/jobs.prisma` | Durable service jobs |
| `models/operations/agent-commands.prisma` | Agent command identity and observed outcomes |
| `models/system/settings.prisma` | Instance settings |
| `models/system/audit.prisma` | Administrative audit history |
| `models/system/notifications.prisma` | Notifications and history indexes |
| `models/system/alert-incidents.prisma` | Administrative incident and delivery state |
| `models/system/operations.prisma` | Durable panel operation tasks |
| `models/system/mail.prisma` | Mail delivery state |
| `models/system/installation.prisma` | First-run installation and onboarding state |
| `models/system/configuration.prisma` | Versioned global configuration and reset plans |

Keep related enums beside their models. A model has exactly one owning file; cross-domain relations do not require duplicate definitions or imports. Keep schema examples and backup `.prisma` files outside this directory because it is loaded recursively.

The `models/` directory groups definitions by domain: `identity`, `infrastructure`, `services`, `eggs`, `plugins`, `appearance`, `operations` and `system`. Add definitions to the owning domain rather than introducing a new folder for every individual model. The actual schema is authoritative for the current model/enum inventory.

## Boundaries

- Prisma-generated types describe persistence and stay in the backend. Public request/response contracts belong in `packages/types`, grouped by domain.
- `ServiceSummary` uses an explicit backend projection; encrypted configuration and obsolete Server relations are not public fields.
- `SERVICE_PERMISSIONS` and `ServicePermission` in shared types describe local membership grants. They do not grant global administrative RBAC capabilities.
- Plugin-specific tables remain in plugin-owned schemas, created by plugin migrations during installation. Do not add a plugin's business tables to the core schema simply to support a local preview.
- Do not create a Prisma client or connection pool per feature module.

## Validation and migrations

Run `pnpm --filter backend prisma:validate`, `prisma:generate` and `build`. CI also applies the complete migration chain in disposable PostgreSQL and tests actual constraints and data upgrades.

The file split was checked against the original local schema with `prisma migrate diff --from-schema <baseline> --to-schema prisma --script --exit-code`: the difference was empty before behavioral/schema changes.

Existing migration SQL is authoritative for `CHECK` constraints, partial unique indexes and other database features not fully represented by model declarations. Do not replace the migration chain with `db push` on an existing panel database.

`20261122010000_service_members_cutover` migrates legacy servers/members and terminal job links, preserving original records in the inert `tyravex_legacy_hosting` archive. It rejects active legacy work, unknown member grants, ownership conflicts and inconsistent job links. `20261122020000_notification_query_indexes` adds per-user history indexes. Applying either migration to the panel database requires explicit operator approval.

Retired Server global permissions and their role assignments are archived instead of automatically converted into broader Service privileges. Current Service grants remain intact; administrators can review historical grants in the archive. The initializer creates only current permissions and no longer grants retired Server permissions.

The archive is intentionally outside the active Prisma model. Archive records never authorize requests or dispatch work. Original owners and grants remain inspectable without preventing deletion of current accounts.
