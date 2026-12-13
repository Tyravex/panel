# Workspace validation — 2026-11-22

Validation used the local panel workspace, including its existing uncommitted changes. No Git staging, commit, push or restoration was performed.

## Results

| Check                                            | Result                                                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Workspace package builds                         | PASS: shared types, backend and production frontend                                                                    |
| Compiled shared runtime exports                  | 2 PASS                                                                                                                 |
| Backend unit/HTTP suites                         | 274 suites; 2404 PASS; no TODO                                                                                         |
| Frontend suites                                  | 113 suites; 420 PASS                                                                                                   |
| PostgreSQL integration and language E2E          | 14 suites; 52 PASS                                                                                                     |
| Additional Marketplace HTTP integration          | 8 PASS                                                                                                                 |
| Real panel-to-Go-agent WSS interop               | 3 PASS                                                                                                                 |
| Real Redis rate-limit integration                | 4 PASS                                                                                                                 |
| Support Center isolated database workflow script | PASS: upgrade, roles, assignment, pagination, note isolation, both consent flows, revocation and plugin data lifecycle |

The named automated suites total **2893 passing tests**, plus the separate Support Center workflow script. The former 13 TODO entries are now executable registration-security integration tests, included in the PostgreSQL total. The backend build and unit/integration suites were revalidated after this follow-up. `pnpm verify` passed during the preceding structural validation; unchanged frontend, shared-export, Marketplace HTTP and Go interop results are retained from that run.

All PostgreSQL migrations applied successfully to empty disposable test databases. PostgreSQL and Redis test containers and their temporary data were removed after use. No test targeted the panel database or application Redis. Go interop ran against the existing local agent repository without changing agent source files.

## Regressions and maintenance

- The Support Center preview test now waits for navigation to the created ticket and supplies the missing staff-query mock.
- Demo filesystem tests cover directory copy plus undo/redo after splitting the explorer model.
- The Go interop test now targets the current agent package `internal/transport/panelws` instead of the removed parent package.
- Compiled shared exports remain tested through `@shared/types` after domain reorganization.

## Remaining diagnostics

The global ESLint check does **not** pass. The final diagnostic snapshot reports 54 frontend errors and 11 warnings, and 35,367 backend errors and 511 warnings. The backend total includes extensive pre-existing Prettier formatting debt and unsafe-type diagnostics. These findings were recorded separately from passing type checks and tests; rules were not disabled to obtain a clean result. Diagnostic JSON is available in the local `local-data/project-frontend-eslint-final.json` and `local-data/project-backend-eslint-final.json` files.

The frontend build still emits its existing large-bundle warning. Redis integration passed but Jest reported delayed process shutdown; the process exited normally and the owned test container was removed. No production service installation or bot/game-server process was started as part of this structural validation.

Raw local test logs are under `local-data/project-*.log`. They are diagnostic artifacts, not replacement source files or published release artifacts.
