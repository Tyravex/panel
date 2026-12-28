# Workspace module structure

## Shared contracts

`packages/types/src/index.ts` is the public entry point. Applications import runtime constants and contracts through `@shared/types`. Domain folders own their internal dependencies and re-export public members from their `index.ts` files:

```text
packages/types/src/
  account/           Profile and account preferences
  admin/             Administrative account views
  artwork/           Artwork contracts and resolution
  audit/             Audit history and catalog
  auth/              Authentication requests, responses and JWT payloads
  branding/          Instance identity, assets, footer policy and history
  domains/           Service addresses and domains
  eggs/              Definitions, catalog and management
  languages/         Public language discovery responses
  locations/         Infrastructure locations
  marketplace/       Plugin repositories and updates
  network/           Port allocation contracts
  nodes/             Node records, credentials and updates
  notifications/     Notification records, preferences and administrative alerts
  panel-updates/     Update policy, installation and real progress
  plugins/           Native plugin manifests and managed roles
  rbac/              Core permission catalog and role request/response contracts
  regions/           Infrastructure regions
  services/          Installation and provisioning contracts
    configuration/   Owner configuration and project source choices
    installation/    Job summaries and power actions
    schedules/       Schedule drafts and public execution history
    workspace/       File, project manifest, runtime and backup responses
    minecraft/       Minecraft versions and configuration
    steam/           Steam installation contracts
    databases/       Database provisioning, workspace and backups
    identity/        Workload identity responses
    operations/      Diagnostics and restart policy
    organization/    Per-account service library preferences
    presentation/    Service card links
    software/        Engine/version change plans and outcomes
    transfers/       Service transfer plans and state
  setup/             Installation readiness and onboarding
  system-settings/   Global configuration, versioning and validation
  users/             Public account DTO
  themes/            Theme records, selectable themes and color token contract
```

The installation contract previously at `packages/types/src/service-install-contract.types.ts` now lives in `packages/types/src/services/service-install-contract.types.ts`. Its exported names and runtime capabilities remain available through the public package entry point. Public-export tests load the compiled package to catch missing runtime exports independently of TypeScript declarations.

`NodeRecord`, `NodeCredentials` and `UpdateNodeRequest` have one definition under `nodes`; the frontend API re-exports these shared contracts. UI-only upload progress remains in the frontend's `features/service-files/types/file-transfer.types.ts` rather than becoming a backend contract.

API request/response definitions for roles, installed plugins, language discovery,
account credentials, administrator services and service workspaces live in their
shared domains. Existing frontend API modules re-export these types to preserve
plugin and feature import paths. Backend validators retain their decorators and
implement shared request interfaces; validation and authorization stay server-side.

Shared wire timestamps default to strings. Contracts used before HTTP serialization
may explicitly use a timestamp type parameter such as `PluginRecord<Date>` or
`OverviewData<Date>`. Schedule calculation retains its internal `Date` input by
deriving it from the shared schedule draft. Prisma records, transport sessions,
React props, browser upload progress and plugin-owned contracts are not moved into
this package.

Theme color keys and token shapes are shared by the backend validator and the
frontend renderer; CSS variable mapping and theme previews remain frontend code.
Language selectors reuse the language-discovery contract rather than defining a
second copy of each option. Account preference writes also have a shared input.

Notification alert exports are owned by `notifications/index.ts`; the root barrel
re-exports that domain. Do not duplicate its per-file export list at the root.
The footer documentation destination is shared branding policy. Only recognized
former official defaults are redirected; administrator-owned links and an empty
link list remain intact.

## Node administration

The node page coordinates permissions, queries, grouping and user actions. `features/nodes/lib/nodeGrouping.ts` owns region/location grouping; `nodePresentation.ts` owns country flags and display helpers. `NodeTable` and `NodeDeleteDialog` own their respective views. The page retains deletion lifecycle coordination and focus restoration.

Node detail/create routes compose `NodeDetailsScreen` and `NodeCreateScreen`.
`useNodeDetails` and `useNodeCreation` own their existing request/form lifecycles;
tab configuration lives in `nodes/config`. Region management follows the same
split under `features/regions`. Software changes use `useSoftwareChange` and
`SoftwareChangeForm`; preview/confirmation/expiry rules remain in that feature.

## File workspaces

`features/service-files` owns the live service file explorer:

```text
components/          Explorer views and reusable visual controls
hooks/               Shared keyboard shortcuts and selection
runtime/             Live explorer model, command queue and runtime file operations
types/               UI transfer and explorer contracts
utils/files/         Paths, filtering, validation and drop handling
```

`RuntimeFileExplorer` renders live state supplied by `useRuntimeFileExplorer`.
Runtime transfers, progress, history and uploads remain in their owning hooks.
`ExplorerEntry` is defined in `types/files.types.ts`; live controls do not depend
on demo fixtures. The retired demo explorer and unused `features/servers`
compatibility exports have been removed.

## Code comments

Use English comments to explain invariants, trust boundaries, concurrency rules
and recovery decisions that are not obvious from names. Keep them beside the
owning function or branch; update them when behavior changes. Public contracts
should document wire formats and semantics such as explicit deletion versus an
unchanged secret. Avoid restating straightforward code or including credentials,
tokens and real customer data in examples. Plugin-owned implementation comments
belong in the canonical plugin source, not generated application mirrors.

## Tests and verification

Tests live in module `test` folders, with shared samples in `test/fixtures`. Workflow DTO tests live next to the workflow module; trusted proxy tests live in the backend's core `src/test` folder.

- `pnpm verify`: build all workspace packages, then run shared public-export tests, backend tests and frontend tests.
- `pnpm --filter backend run lint:check`: read-only backend lint; unlike the existing `lint` command, it does not apply fixes.
- `pnpm --filter frontend run lint`: read-only frontend lint.
- `pnpm --filter backend run test:database:temporary`: apply migrations and run PostgreSQL/Redis integration/E2E tests in owned disposable containers, then remove them. This requires explicit permission for database tests. Docker allocates loopback ports; the runner does not stop other containers or reuse application databases.

`apps/backend/scripts/database/temporary-postgres.cjs` and `temporary-redis.cjs` own the disposable datastore lifecycles. The runner passes its own connection URLs to child processes and does not load the application environment for database execution. Container removal requires an exact run-specific name and ownership label. The real registration-security contract is described in [registration security contracts](../testing/registration-security-contracts.md). See [Testing](../testing/README.md) for the current command sequence and distinctions between test runners.

Database tests, Redis tests and Go interop require their respective external tools. They are separate from the default unit/HTTP verification command.
