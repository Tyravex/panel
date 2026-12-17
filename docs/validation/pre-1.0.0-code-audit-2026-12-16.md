# Pre-1.0.0 source audit — 2026-12-16

Status: local hardening and verification complete as listed below. **This is not
a stable-release approval or a deployment record.** The source baseline is
`83870c39c5150683f44c477408d686179af66b13` / `v1.0.0-rc.6`. This record covers
the local hardening changes prepared after that baseline, including the
previously approved overview simplification.

## Scope and method

Repository-wide automated checks covered the tracked source areas: 2,684 files
under `apps`, `packages`, `deployment` and `scripts` at the audit baseline. This
inventory is not a claim of manual line-by-line review or a coverage percentage.
Targeted source review covered authentication and role guards, service access,
account credentials, agent-only delivery endpoints, public controllers, update
receipts, plugin recovery, source composition and dependency packaging.

The audit included full application type checks (including tests), production
builds, unit and disposable-database integration tests, source scans for test
placeholders, unsafe execution patterns and accidentally committed credentials,
and production UI checks in an isolated browser. The credential scan's private
key marker was an intentional rejected-input test fixture, not a key.

No application database migration, seed, reset or data repair was performed.
Existing Docker deployments, agents and hosted services were not updated or
restarted. PostgreSQL/Redis tests used uniquely labelled disposable containers;
their runner removed those containers and their temporary data.

## Changes

- Updated dependencies within their existing major release lines, including
  NestJS 11, Prisma 7, React 19, React Router 7, Axios 1 and i18next 26.
  The lockfile and narrowly versioned transitive overrides retain patched
  lodash, DOMPurify, semver and Effect releases. No incompatible glob major was
  forced into legacy callers merely to clear an advisory.
- Pinned pnpm 10.34.10 and removed the unused pnpm 8 development dependency.
  Removed unused `ts-node-dev`, bcrypt type stubs and native bcrypt after
  confirming its only runtime consumer was three unreferenced legacy methods.
  Current account creation/password flows already use bcryptjs and remain intact.
- Moved Prisma client/adapter, Nest JWT/Passport, Passport and PostgreSQL runtime
  packages into production dependencies; moved PostgreSQL types to development.
  A new AST-based regression checks non-test backend imports against the actual
  production dependency manifest.
- Update success now requires the literal `healthVerified: true`, an exact target
  version and a string commit identifier. Missing/truthy health metadata and a
  commit coerced from an array are rejected. The existing worker consequently
  rejects those receipts with `UPDATE_HEALTH_PROOF_REQUIRED`.
- Preserved both errors when plugin recovery and filesystem-lock release fail
  together, while retaining the lock and refusing to report success.
- Tightened unknown JSON handling for SFTP endpoint maps and update events and
  added request/payload types at authentication, user and notification boundaries.
- API credential expiration updates while the list is idle. The default expiry
  refreshes when reopening an untouched form; a user's selected expiry is retained.
  The date input now has a distinct accessible label and associated help text.
- Stabilized idle-session callbacks and corrected the notification refresh
  dependency on the current session owner. Existing session-isolation tests pass.
- Removed the completed "Latest deployment" overview block and its unused
  component. History remains available; failures and rollback have a compact
  warning with the original operation link. Active deployment/reconnect views
  remain controlled by the workspace.
- Fixed two frontend test type errors. The Discord test correction was made in
  the canonical plugin repository, its inventory was rehashed, then the panel
  reviewed and synchronized the snapshot. No plugin runtime version or published
  archive was overwritten for this test-only change.
- Fixed the isolated pluginless build to link declared dependencies only, ignore
  extraneous stale links, reject missing required packages and keep shared
  contracts/compiler caches isolated. Added negative and isolation regressions.
- Added CI checks for application test types, high/critical production and build
  advisories, declared runtime imports and isolated dependency-link behavior.
  These workflow changes have not been pushed or run on GitHub in this audit.

## Verified results

| Check | Result |
| --- | --- |
| Backend full type check, including tests | Passed |
| Frontend full type check, including tests | Passed |
| Backend unit/HTTP fixtures | 386 suites / 3,323 tests passed |
| Frontend tests | 257 suites / 1,199 tests passed |
| Disposable PostgreSQL/Redis integration on Prisma 7.10.1 | 50 suites / 254 tests passed; all 74 migrations applied only to the disposable target |
| Installation/configurator/recovery/updater/release tests | 128 tests passed, plus the added runtime-import regression |
| Reviewed composition/dependency linking | 17 tests passed, including dangling extraneous link and missing-dependency controls |
| Shared contracts | 13 tests passed |
| Actual backend/frontend production builds | Passed |
| Actual pluginless builds and compiled runtime smoke | Passed in a separate source copy |
| Lockfile frozen validation | Passed with pnpm 10.34.10 |
| Edge production-bundle fixture audit | 55/55 passed; zero uncaught runtime errors and zero unknown fixture endpoints |

Browser checks used real mouse events and 1440/1024/390/320 px viewports for
Marketplace/account pages and language menus. New checks cover completed and
failed update overviews at desktop and 320 px widths. Authenticated API responses
were fixtures; no real session, plugin installation or service operation occurred.
The temporary browser and fixture server were closed.

## Dependency security and open findings

The initial production audit reported 97 advisory findings (including high and
critical findings). The final production audit reports **zero findings**. After
including correctly classified runtime packages, the complete dependency audit
reports **zero critical/high/low findings and 11 moderate findings**. These are
findings/paths in the package audit, not a count of exploitable application bugs.

The remaining moderate findings are in glob/minimatch paths used by Nest CLI and
test tooling. They are **not marked fixed**. Follow compatible upstream updates;
do not replace glob 7/10 with glob 14 without migrating its consumers and testing
their changed APIs. Relevant advisory records include:

- [glob cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)
- [glob ignore expansion](https://github.com/advisories/GHSA-qxr8-q827-836c)
- [glob root/ignore handling](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)
- [minimatch amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249)
- [minimatch escape behavior](https://github.com/advisories/GHSA-c859-jr93-m5j4)

Whole-repository ESLint is still **not green**. Legacy formatting, generated-code
scope, mock fixtures, React effect/ref patterns and some explicit typing remain
cleanup work. Rules were not disabled to claim a clean audit. The frontend check
currently reports 77 errors with the updated rule set, primarily effect/ref
patterns. Successful compilation/tests are recorded separately from lint.

The build still reports a large initial JavaScript chunk. Route-level code
splitting remains a measured optimization task. Integration logs also contain a
pg 8 deprecation warning about queued client queries; pg 9 migration requires
separate adapter compatibility work. No pg 9 upgrade was performed.

## Release boundaries

The operator's local-only acceptance scope remains in effect. Fresh exact-source
Linux/Windows CI, production Linux acceptance where advertised, external-provider
delivery checks and the planned 24–48-hour candidate observation are not replaced
by this audit. Follow the [stable release gates](../releases/v1.0.0-readiness.md).

At audit time, the RC.6 signed-package workflow was waiting for protected GitHub
`panel-releases` approval. This is a historical observation, not the current
publication status. This audit neither bypasses approval nor publishes or deploys
a release. Prepare a new reviewed candidate for the final source rather than
modifying the existing RC.6 tag/artifacts.

Detailed local evidence is under ignored `local-data/release-audit-*` logs and
`local-data/browser-audit-release-final/`. Logs are verification artifacts, not
files to commit wholesale.

## Update history follow-up — 2026-12-17

The selected receipt now identifies its operation, version, request date and
specific status in a dedicated details component. Recovery phases take priority
over generic command status, use warning styling and remain distinct from failed
plans/downloads. The installer uses the same labels; restored releases do not
count as verified successful installations. Existing PL/EN/DE phase translations
are reused. Expired plans disable both review and confirmation while idle.

The follow-up passed 48 update/i18n tests, frontend type checking and production
build, changed-file ESLint and whitespace checks. These are local results; the
existing Docker deployment was not updated by this work. The build's existing
large-chunk warning remains.
