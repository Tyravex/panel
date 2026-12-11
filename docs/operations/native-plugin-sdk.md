# Native plugin boundary and build workflow

## Ownership

The host owns authentication, ordinary users and services, RBAC, Marketplace,
package validation, reviewed native installation, and the extension SDK.
Support and Last login own their feature code, contracts, routes, translations,
manifests, migrations, role behavior, and tests. Their sources live under
`apps/backend/src/plugins/<key>` and `apps/frontend/src/plugins/<key>` in a panel
build. The reviewed source package in `tyravex-plugins` is the authoring source;
the panel receives checked copies for compilation.

`packages/types` contains general host contracts and plugin SDK contracts. It
does not export Support tickets or Last login filters. Backend and frontend
plugin contracts travel with their owning plugin.

Native code is reviewed and compiled into the host. A remote catalog entry or
uploaded language/theme ZIP cannot execute native code or select a backend
module. Language packages retain their existing purpose of supplying core
interface translations; plugin feature resources use their own namespaces.

## SDK and compatibility

Native manifests declare:

```json
{
  "compatibility": {
    "pluginApiVersion": 1,
    "minimumPanelVersion": "0.0.0"
  }
}
```

The plugin API version must match the host. `0.0.0` explicitly means no minimum
panel release; a development build cannot claim compatibility with a higher
stable minimum. Older language/theme packages without a declaration are marked
legacy. Missing metadata is distinct from a malformed declaration or a known
version mismatch.

English `name` and `description`, localized manifest presentation, and feature
translations belong to the plugin. Exact locale, base locale, and English are
tried in that order. Display metadata grants no permissions and cannot register
code. Frontend and backend use the same generated panel release metadata.

## Host extension points

Backend entries register reviewed definitions and hooks for completed logins,
optional administrative user fields and filtering, role ownership, and delegated
workspace authorization/audit. The SDK owns invocation and boundaries; plugin
code owns SQL and feature rules.

Optional login enrichment has a deadline and a bound on unfinished work. A
provider error cannot turn successful authentication into a failed login.
Optional user fields are declared and bounded; they cannot replace core user
identity, roles, permissions, or pagination metadata. An explicitly requested
plugin filter fails when its provider is unavailable instead of silently
returning a different page of results.

Delegated service access and its audit fail closed on missing providers,
exceptions, or timeouts. Ordinary owner access continues through the host's
existing policies. If a database still contains a native plugin whose role
ownership adapter is absent, rename/delete protection fails closed rather than
assuming its roles are unprotected. Stored assignments and plugin data are not
deleted by changing the compiled plugin selection.

Frontend entries supply routes, sidebar links, service actions, user fields and
filters, role presentation, notification presentation, and plugin-specific
configuration. Each contribution has an error boundary so an optional failed
view does not replace the rest of the panel.

## Reviewed composition

`plugins/native-source.lock.json` records reviewed identities, owned paths, and
source checksums. Generated composition is separate from plugin code:

- Backend entries contain definitions/hooks without Nest module imports.
- Backend module bindings are imported by the application module separately,
  avoiding authentication/RBAC module initialization cycles.
- Frontend entries provide typed UI contributions.

Builds check the lock and generated bindings. They do not download code, accept
new hashes, synchronize files, apply database migrations, or enable a plugin.

## Updating local plugin sources

Prepare and verify the source package in the plugin repository first. Then
review its locally checked files and apply the reviewed source plan:

```powershell
node scripts/plugins/composition.cjs review --source ../tyravex-plugins
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins --apply
node scripts/plugins/composition.cjs generate
pnpm run plugins:check
```

Review is explicit. Synchronization checks both the repository inventory and
the existing managed bytes. A locally edited file is a conflict, not a file to
overwrite. Retired managed files require matching prior hashes and a backup.
Source receipts keep the previous reviewed hashes for later upgrades. These
commands do not change Git state, install the plugin in the database, or restart
the application.

The `capture` command is a separate bootstrap/review tool for establishing the
initial checked source lock. It is not part of a normal build and must not be
used to conceal unexpected local drift.

## Verification

```powershell
pnpm run test:plugins
pnpm run test:pluginless
pnpm --filter backend typecheck
pnpm --filter frontend typecheck
```

The pluginless verification copies actual host sources into an isolated
directory, removes the physical plugin directories, generates empty composition,
and builds shared types, backend, and frontend. It uses isolated workspace type
outputs and keeps compiler artifacts outside the live backend output. Compiled
SDK checks cover empty optional enrichment and denial of unavailable delegated
access. It does not substitute a small fixture application for the panel.

Feature unit tests run in the full composition. Database integration tests use
the separate temporary PostgreSQL/Redis runner, never the application database.
