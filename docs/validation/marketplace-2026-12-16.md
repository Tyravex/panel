# Marketplace verification — 2026-12-16

## Behavior

- Native and packaged plugins share one compact card shell with aligned actions.
- Display metadata stays in plugin manifests and repositories; management labels
  are provided by the host in English, Polish and German.
- An optional plugin-owned Marketplace card is no longer treated as proof that
  executable native code is available. Both frontend and backend inventory must
  expose the same compiled version before installation or upgrade is offered.
- Native host compatibility rejection takes precedence over a frontend acceptance.
- Missing publication metadata is distinguished from a failed catalog lookup.
- Inventory queries are shared across cards and scoped to the current account,
  session generation and explicit refresh. Late responses from a previous login
  cannot populate the new account's cards.
- Native installation uses the existing confirmed lifecycle endpoint. Package
  installation retains the ZIP file installer. Plugin previews remain plugin-owned.

## Verification

| Check | Result |
| --- | --- |
| Frontend production build | PASS |
| Backend production build | PASS |
| Frontend tests | 255 suites, 1188 tests PASS |
| Plugin module tests | 13 suites, 52 tests PASS |
| Shared contract/public export tests | 13 tests PASS |
| Reviewed native plugin composition | PASS |
| Diff whitespace validation | PASS |

The new tests cover confirmed native installation without a custom card, preview
without installation, frontend/backend version mismatch, host incompatibility,
publication lookup failure, shared requests, read-only administrators, account
switches, package file installation and routing to the existing package update flow.

No application database operation, migration, local Docker update or service
restart was performed for this Marketplace change. Production compilation still
reports the pre-existing frontend bundle-size warning. The separate full frontend
test type-check limitation is recorded in the shared-contract audit.
