# Workspace module structure

## Shared contracts

`packages/types/src/index.ts` is the public entry point. Applications import runtime constants and contracts through `@shared/types`. Domain folders own their internal dependencies and re-export public members from their `index.ts` files:

```text
packages/types/src/
  account/           Profile and account preferences
  admin/             Administrative account views
  artwork/           Artwork contracts and resolution
  auth/              Authentication requests, responses and JWT payloads
  domains/           Service addresses and domains
  eggs/              Definitions, catalog and management
  locations/         Infrastructure locations
  marketplace/       Plugin repositories and updates
  network/           Port allocation contracts
  nodes/             Node records, credentials and updates
  plugins/           Native plugin manifests and managed roles
  rbac/              Core permission catalog
  regions/           Infrastructure regions
  services/          Installation and provisioning contracts
    minecraft/       Minecraft versions and configuration
    steam/           Steam installation contracts
  support-center/    Support contracts and native manifest
  users/             Public account DTO
```

The installation contract previously at `packages/types/src/service-install-contract.types.ts` now lives in `packages/types/src/services/service-install-contract.types.ts`. Its exported names and runtime capabilities remain available through the public package entry point. Public-export tests load the compiled package to catch missing runtime exports independently of TypeScript declarations.

`NodeRecord`, `NodeCredentials` and `UpdateNodeRequest` have one definition under `nodes`; the frontend API re-exports these shared contracts. UI-only upload progress remains in the frontend's `features/service-files/types/file-transfer.types.ts` rather than becoming a backend contract.

## Node administration

The node page coordinates permissions, queries, grouping and user actions. `features/nodes/lib/nodeGrouping.ts` owns region/location grouping; `nodePresentation.ts` owns country flags and display helpers. `NodeTable` and `NodeDeleteDialog` own their respective views. The page retains deletion lifecycle coordination and focus restoration.

## File workspaces

`features/service-files` owns the implementation used by services and legacy server pages:

```text
components/          Explorer views and reusable visual controls
hooks/               Demo explorer model, filesystem, uploads and selection
runtime/             Live explorer model, command queue and runtime file operations
types/               UI transfer and explorer contracts
utils/files/         Paths, validation, archives and drop handling
demo/                Demo fixtures and presentation constants
```

`RuntimeFileExplorer` renders live state supplied by `useRuntimeFileExplorer`. `ServerFilesPanel` renders the demo state supplied by `useDemoFileExplorer`; filesystem history and uploads remain separate hooks. The compatibility files in `features/servers` explicitly re-export existing values and types. They do not own a second implementation.

## Tests and verification

Tests live in module `test` folders, with shared samples in `test/fixtures`. Workflow DTO tests live next to the workflow module; trusted proxy tests live in the backend's core `src/test` folder.

- `pnpm verify`: build all workspace packages, then run shared public-export tests, backend tests and frontend tests.
- `pnpm --filter backend run lint:check`: read-only backend lint; unlike the existing `lint` command, it does not apply fixes.
- `pnpm --filter frontend run lint`: read-only frontend lint.
- `pnpm --filter backend run test:database:temporary`: apply migrations and run PostgreSQL/Redis integration/E2E tests in owned disposable containers, then remove them. This requires explicit permission for database tests. Docker allocates loopback ports; the runner does not stop other containers or reuse application databases.

`apps/backend/scripts/database/temporary-postgres.cjs` and `temporary-redis.cjs` own the disposable datastore lifecycles. The runner passes its own connection URLs to child processes and does not load the application environment for database execution. Container removal requires an exact run-specific name and ownership label. The real registration-security contract is described in [registration security contracts](../testing/registration-security-contracts.md). See [Testing](../testing/README.md) for the current command sequence and distinctions between test runners.

Database tests, Redis tests and Go interop require their respective external tools. They are separate from the default unit/HTTP verification command.
