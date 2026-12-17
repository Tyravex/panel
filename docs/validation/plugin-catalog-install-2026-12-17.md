# Plugin catalog installation — local verification

Validated on 17 December 2026 against the local workspace. No application database,
Docker deployment, agent, service, commit or published release was changed.

## Behavior

- Native plugin installation and upgrades use a short button confirmation with
  name/version information. Uninstallation retains identifier confirmation and
  the separate data deletion choice.
- Official language/theme cards offer direct catalog installation. Community ZIP
  imports and the general manual file installer remain available separately.
- Shared request types live under `packages/types/src/marketplace`.
- The new backend module lives under `modules/plugins/marketplace/installation`;
  its authenticated endpoint accepts only a pinned version and SHA-256. The
  server chooses the official source and validates checksum, manifest identity,
  type, version and host compatibility before invoking the existing installer.
- Installation records repository provenance. Existing plugin reservations keep
  concurrent attempts from overwriting one another. No schema migration is needed.
- After success the installed inventory and language resources refresh. Stale
  session responses cannot close or update a new administrator's install dialog.

## Validation

| Check | Result |
| --- | --- |
| Full backend suite without application DB access | PASS — 390 suites, 3362 tests |
| Full frontend suite | PASS — 264 files, 1229 tests |
| Frontend plugin regression tests after dialog refactoring | PASS — 14 files, 60 tests |
| Backend and frontend TypeScript/build | PASS |
| New catalog module and changed frontend plugin files ESLint | PASS |
| Browser checks of compiled frontend | PASS — 11 checks |
| Official German release download and ZIP inspection | PASS — 1.2.14 |

Browser verification used loopback API fixtures, with no writes to the panel.
Widths 1440, 390 and 320 px were checked for native/catalog confirmations,
installation status refresh and immediate availability of German in the language
selector. No uncaught browser exceptions or unexpected API endpoints occurred.

The published German package was separately fetched through the compiled panel's
bounded downloader and checked using its ZIP inspector. The 130992-byte archive
matched the official catalog's SHA-256:
`4a8df02b0133ce5a32edc0e19b298611ad63e2657e439f16d2bbb407baa47c08`.
This verifies the published package; it does not install it in the application DB.

Existing legacy installer tests retain their earlier lint findings concerning
untyped Jest mock values. The new catalog tests and production module pass lint.
The frontend build retains the existing bundle-size warning.

Logs and browser artifacts are stored in ignored `local-data/plugin-install-*`,
`local-data/browser-catalog-install` and `local-data/german-catalog-verification.json`.
