# Marketplace and language archive fixes — 2026-12-16

The audit reproduced two defects missed by metadata-only checks: the Last login
card always claimed to be unpublished, and German 1.2.13 contained an array at
`setup.steps` rejected by both host translation validators. A failed native
inventory request also left cards labelled as still checking availability.

## Resulting behavior

- Plugin manifests remain authoritative for plugin versions, translations,
  minimum panel versions and required plugin API. The panel owns only its current
  build identity, compatibility comparison and generic management UI.
- A compatibility tip lists concrete requirements and states that package contents
  are validated separately; it no longer repeats the compatibility label.
- Inventory failure has a separate status and retry action. Preview never
  installs a plugin, and inventory/compatibility failures keep installation blocked.
- Last login 0.2.1 uses catalog publication data in its legacy card and does not
  infer an unpublished release from a missing version. Approved code is composed
  from the canonical plugin repository, not edited only in the panel mirror.
- German 1.2.14 uses numeric object keys for setup labels. The panel setup reads
  the same indexed keys from legacy built-in arrays or object resources.
- The plugin packager now rejects unsupported translation leaves and enforces
  aggregate host limits. A new required plugin CI job compiles the actual panel
  host, inspects the exact ZIP through its backend reader, registers resources
  through the frontend loader and resolves the first/last German setup labels.
  It performs no installation, migration or database connection.

## Local checks

- Frontend production build and all 255 suites / 1,192 tests passed.
- Backend production build passed. Full backend tests initially reported only
  two outdated accepted-version expectations after the independent native version
  bump. Those assertions now explicitly include 0.2.1 and all supported installed
  predecessors; both suites / 19 tests passed on rerun. Main CI checks the complete
  backend suite on the final source.
- The isolated database lifecycle check compares the stored installation version
  with the plugin-owned manifest, replacing a stale host-side 0.2.0 expectation.
- Public-image CI jobs use an isolated Docker configuration. The update executor
  preserves `DOCKER_CONFIG` for its fixed Docker commands while continuing to
  exclude panel secrets; regression tests cover inheritance and native isolation.
- Shared contract tests: 13 passed. Composition tests: 13 passed. Native source
  synchronization tests: 60 passed.
- German checks: translation comparison passed, 17 validation cases, 18 manifest
  cases, 8 archive cases and 25 registry cases passed.
- The exact German 1.2.14 ZIP passed the real compiled backend package reader and
  actual frontend resource validator/registration. Unsupported arrays were
  rejected by both loaders as a negative control.
- Edge browser checks: **53/53 passed**, with actual mouse input, desktop/tablet/
  390 px/320 px geometry, account pages, inventory/publication failures, native
  version mismatch, compatibility rejection and identifier confirmation. PL/EN/DE
  selection persisted and changed plugin-owned names. No uncaught exception or
  console error; zero plugin-install requests.

Authenticated browser views used the actual built production bundle and controlled
API fixtures on an ephemeral loopback server. This is not a full end-to-end test
of existing accounts, agents or services. The existing local login and anonymous
protected-route redirect were checked separately. Local evidence is under ignored
`local-data/browser-audit-20261216/`; temporary test processes were closed.

No running Docker container, agent or service was updated and no local database
operation was performed. The prior full test-only TypeScript issue in the Discord
plugin test remains outside this fix; production builds and executable tests pass.
