# Shared API contract audit — 2026-12-16

## Scope

Local source audit and contract relocation into `packages/types`. No database
operations, migrations, Docker updates, service restarts or Git publication were
performed for this work.

The shared package now owns request/response definitions for roles, plugin
records and package results, language discovery, account credentials and language
preferences, administrator services, owner configuration, installation job
summaries, project manifests, runtime files, backups, schedules, Egg result
summaries, node capabilities and themes.

Existing application import paths re-export moved public names for compatibility.
Backend DTO validation remains in the backend. Wire timestamps remain strings;
selected pre-serialization contracts explicitly accept a timestamp type parameter.
Theme color keys and project source modes have one shared runtime definition.

React props, CSS rendering, browser upload/selection state, internal Prisma and
transport types, and plugin-owned contracts remain in their owning modules.

## Verification

| Check | Result |
| --- | --- |
| Shared package compilation | PASS |
| Frontend production build | PASS |
| Backend production build | PASS |
| Shared public exports, compile-time contracts and dependency boundaries | 13 tests PASS |
| Frontend suite | 253 suites, 1175 tests PASS |
| Backend suite, without database integration | 386 suites, 3309 tests PASS |
| Frontend suite after final theme/language contract relocation | 253 suites, 1175 tests PASS |
| Backend theme validator and service after final relocation | 2 suites, 14 tests PASS |
| Native plugin composition tests | 13 tests PASS |
| Native plugin composition check | PASS |
| Diff whitespace validation | PASS |

The production frontend build retains the existing bundle-size warning.

## Existing test type-check limitation

The full frontend `typecheck` command includes a pre-existing plugin test error at
`apps/frontend/src/plugins/discord-notifications/runtime/test/DiscordPreview.test.tsx:57`:
Testing Library's `getByRole` options do not accept `exact`. This file was not
changed by this work. Production compilation and the executable frontend tests
pass. The correction belongs in the canonical plugin source followed by the
reviewed native plugin composition workflow, rather than a direct edit of the
generated panel mirror.
