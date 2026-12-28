# Structure correction and footer links — 2026-12-28

## Approved scope and outcome

This implements the first structural corrections approved after the
[local structure audit](structure-audit-2026-12-28.md), including the reported
obsolete footer documentation destination. Existing uncommitted plugin and
notification bug fixes remain in the working tree. No publication or deployment
was performed.

## Frontend ownership

- `shared/session/model/auth.store.ts` owns the single authenticated account and
  session generation. Host imports use the lower layer. `app/store/auth.store.ts`
  re-exports the same instance for reviewed plugin compatibility. Plugin mirrors
  were not edited; the language/presentation store retains its existing role.
- `entities/service/model` owns the service representation and shared access
  context. The former feature context is a non-visual compatibility re-export.
  Existing providers constrain new consumers, covered by a render regression test.
- `entities/service/api` owns common workspace transport and identity invalidation.
  `lib` owns shared service formatting/errors/classification. `presentation` owns
  profile icons. File and artwork features no longer import service feature
  internals. Workspace navigation and game-specific tools remain feature code.
- `features/admin-network/components/NodeDomainNetwork.tsx` owns the administrative
  node network composition. The DNS domain no longer depends on that screen.
- Sidebar item/section types live in `config/navigation.types.ts`; existing public
  type exports remain available. Preference synchronization and notification
  helpers import their existing shared contracts directly rather than hook/store
  re-exports.
- Dependency tests now protect shared, entities, features, file/artwork interfaces
  and the DNS/administrative-network direction.

The audit found 132 upward feature declarations. The final static check finds
none. This is a declared-boundary check, not a proof of every possible dynamic
dependency or a general security certification.

## Thin routes and feature modules

| Route file | Before | After | Owning implementation |
| --- | ---: | ---: | --- |
| `pages/admin/nodes/AdminNodeDetailsPage.tsx` | 601 lines | 3 lines | `features/nodes/{hooks/useNodeDetails,components/NodeDetailsScreen,config/nodeDetailsTabs}` |
| `pages/admin/nodes/AdminNodeCreatePage.tsx` | 347 lines | 3 lines | `features/nodes/{hooks/useNodeCreation,components/NodeCreateScreen}` |
| `pages/admin/regions/AdminRegionsPage.tsx` | 499 lines | 3 lines | `features/regions/{hooks/useRegionsManagement,components/RegionsManagement,config/regionForm}` |
| `pages/services/ServiceSoftwareChangePage.tsx` | 415 lines | 28 lines | `features/services/software/{hooks/useSoftwareChange,components/SoftwareChangeForm}` |

Routes, permissions, query parameters, software preview/confirmation/expiry rules
and unsaved-change behavior remain in the existing flows. Software mutation calls
are owned by the hook rather than inline view callbacks. Existing node/region/
software behavior tests pass. API error extraction reuses the shared helper with
an optional caller-specific fallback.

## Backend workspace broker

The broker facade decreased from 1,016 to 445 lines. It retains Nest lifecycle,
shared pending/cache state, the existing node transport and public method surface.

- `workspace-authorization.ts`: original actor/ownership and delegated-context checks.
- `workspace-dispatch.ts`: reservations, transactional preparation, dispatch and timeouts.
- `workspace-results.ts`: authenticated delivery, progress and terminal result handling.
- `workspace-broker.types.ts`: internal coordinator references; these are not wire DTOs.

No queue, Prisma client or transport was duplicated. Existing transaction locks,
operation IDs and unknown-outcome behavior remain in place. Focused broker tests
include service members, support delegation, runtime metrics, console, file and
backup paths; the complete default backend suite also passes.

## Footer correction

`createDefaultPanelFooterLinks` now uses `https://github.com/Tyravex/docs` as the
canonical documentation destination. `normalizePanelFooterLinks` recognizes only
the former official `panel/tree/main/docs` and `panel/blob/main/docs/README.md`
defaults and resolves them to that destination. Both backend presentation and
the shared footer use the rule, including responses from an older backend.

No database write is required. Administrator custom links, internal help routes,
empty link lists, copyright and personalization attribution remain intact. This
does not guess a public documentation domain or rewrite arbitrary custom URLs.
Shared policy tests and the rendered-footer regression cover these distinctions.

## Contracts, tests and documentation

- Notification alert re-exports now belong to `notifications/index.ts`; public
  root names remain available through that barrel.
- Plugin composition/dependency-link tests moved into `scripts/plugins/test`.
  Root `test:plugins`, CI and current tooling documentation use the new location.
- Architecture, account/session, frontend ownership, backend broker, shared layer
  and Prisma inventories were updated. The Prisma README now covers all 46 model
  files, including the 18 previously omitted files. Plugin batch and notification
  mutation-context behavior are documented with their owners.
- Operational guides remain in the separate English documentation repository.
  Historical audit results are retained rather than rewritten as new evidence.

Most changed host files contain mechanical import updates. Moves were not used to
change service state, permissions, database schema or plugin activation.

## Verification actually performed

| Check | Result |
| --- | --- |
| Complete frontend suite after the final domain moves | 329 suites / 1587 tests PASS |
| Complete default backend suite | 442 suites / 3817 tests PASS |
| Focused workspace broker suite | 13 suites / 84 tests PASS, included in backend total |
| Shared contract/public export/footer policy tests | 32 tests PASS |
| Relocated plugin tooling tests | 17 tests PASS |
| Frontend and backend TypeScript checks | PASS |
| Frontend and backend ESLint | PASS |
| Frontend and backend production builds | PASS |
| Reviewed native plugin composition | PASS during both builds |
| Final architecture direction and Prisma inventory checks | PASS |
| Relative Markdown file targets | PASS |
| `git diff --check` | PASS |

Test evidence is in ignored `local-data/structure-*-20261228.log`. Deliberate
negative-payload and unavailable-provider cases emit expected test warnings;
they are not live backend observations. Early failing lint/type checks were fixed
and the affected final checks were rerun successfully.

Database/integration suites were not run for this behavior-preserving structural
change. No database access/migration, Docker update, live service or agent restart,
Git commit, push or tag was performed.

## Remaining optional extractions

The audit's other large-file candidates remain future, bounded improvements:
node/service/Egg administration services, the runtime explorer/editor, branding
state and host configurator rendering. They should be split when a clear additional
responsibility can be isolated with its existing tests. Their size alone does not
justify changing every file or introducing empty scaffolding in this change.

The subsequent authorized work is recorded separately in the
[module extraction follow-up](structure-follow-up-2026-12-28.md). The verification
counts above describe this original stage and are retained as historical evidence.
