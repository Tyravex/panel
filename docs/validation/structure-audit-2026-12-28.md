# Local structure and documentation audit — 2026-12-28

Follow-up: approved corrections and their fresh verification are recorded in
[Structure correction and footer links](structure-refactor-2026-12-28.md). The
findings below retain the pre-change audit snapshot.

## Decision

The agreed modular architecture is established, but the current checkout does not
fully comply with its own dependency and thin-page rules. Targeted restructuring
is warranted. A complete directory rewrite, a second transport/queue, or moving
all local interfaces into `packages/types` would not improve the architecture.

This report is the requested audit deliverable. Existing application files and
documentation have not been changed as part of this audit. Code moves and edits
to existing guides require approval of the concrete plan below under the user's
collaboration rules. Earlier uncommitted bug fixes remain intact.

## Scope and method

- Inspected the local working tree, including uncommitted tracked and untracked
  source files; no GitHub checkout was used as the source of truth.
- Read `docs/architecture/{module-rules,frontend,backend,repository-structure,
  workspace-module-structure,account-module-structure}.md`, contribution rules,
  selected module READMEs and the relevant CI configuration.
- Inventoried 3,248 files under frontend/backend source, Prisma, shared contracts,
  scripts, deployment and panel docs using `rg --files`. Ignored dependencies,
  build outputs, backups and runtime storage are outside this source inventory.
- Measured source sizes and inspected TypeScript imports/exports with the
  TypeScript AST. Manually reviewed key dependency edges and large entry points.
  This is a whole-inventory architecture audit, not a manual review of every line
  or a new security/performance certification.
- Checked relative Markdown file targets in 110 panel Markdown files and 81 files
  in the sibling `docs` repository. This check excludes fenced examples and remote
  URLs; it does not validate remote availability or heading fragments.
- The agent and Egg repositories were not re-audited internally in this task.

## Ownership assessment

| Area | Assessment | Action |
| --- | --- | --- |
| Frontend top-level layers | `app`, `pages`, `features`, `entities`, `widgets`, `layouts`, `shared`, `styles` are present | Keep the layers; correct specific dependency violations |
| `app/router` | Route composition is already split into domain route files | Keep; no wholesale router rewrite |
| `shared` | Existing boundary test passes; production shared code does not import higher frontend layers | Keep generic UI/session/transport ownership |
| Session identity | Authoritative auth state remains in `app/store`, imported from features | Move its implementation to the lower session layer with a compatibility re-export |
| Frontend pages | Several routes still own requests, form transitions and complex rendering | Extract specific feature hooks and views |
| Backend | Domain modules, existing infrastructure, Prisma and RBAC are separated | Keep the modular monolith; split concentrated services locally |
| `packages/types` | 128 source files, framework-free domain contracts; public-export tests pass | Preserve public exports; normalize notification barrel ownership |
| Prisma | 46 model files already grouped into eight domain folders | Keep the split and ordered migration history; refresh the inventory documentation |
| Native plugins | Reviewed composition matches the current local lock and generated bindings | Preserve synchronized mirrors; author business changes in `tyravex-plugins` |
| Tests | Tests are overwhelmingly inside owning `test` directories | Two script tests are the remaining naming/location exception |
| Documentation | Separate English docs repository and code-local architecture/history are established | Update stale current descriptions; preserve historical evidence |
| Runtime/local artifacts | Audited `.tmp`, `local-data`, backups and named root logs are not tracked | Do not move them into source or publish them |

## A. Dependency findings

### A1. Feature-to-application dependency — next architectural priority

Found **132 static import/export declarations** from frontend feature files to
`@/app/store/auth.store`. The store is a real implementation, not a compatibility
re-export. This conflicts with the documented direction `features -> entities/shared`
and the rule that `app` owns composition rather than lower-layer state.

Recommended sequence:

1. Put the authoritative auth/session store in
   `apps/frontend/src/shared/session/model/auth.store.ts`.
2. Use a shared contract or an appropriate lower-layer session type; do not make
   the new shared implementation import `entities/User`.
3. Keep `app/store/auth.store.ts` as a temporary re-export so existing tests and
   reviewed plugin paths continue to resolve to the **same store instance**.
4. Migrate host imports in bounded groups. Plugin-owned imports must be changed in
   the canonical plugin repository and synchronized through composition.
5. Test login, logout, session generation, preferences and account switching.

This must not create another auth store beside the existing one. The separate
`shared/session/model/user.store.ts` also stores presentation/language preferences;
its relationship to identity must be documented and tested rather than merged
mechanically during a file move.

### A2. Cross-feature coupling — review domain interfaces

Found **87 cross-feature static declarations**. This count includes legitimate
compositions and type imports; it does not mean 87 functional defects.

The most relevant module-level bidirectional relationships are:

- `services <-> service-files`: the workspace renders the explorer, while the
  explorer imports workspace API, access and identity-query details from services.
- `services <-> artwork`: service views consume artwork, while artwork views depend
  on service APIs and context.
- `domains <-> admin-network`: node address administration composes domain forms,
  while `domains/NodeDomainNetwork.tsx` imports address entries/navigation from
  `admin-network`.

Keep the agreed `features/service-files` owner. Introduce explicit narrow feature
interfaces or inject required APIs/context at the composition boundary; do not put
service-specific operations in generic `shared`. For networking, the administrative
composition should own the combined page so the domain module does not depend on
its administrative screen.

### A3. Cycles: distinguish types from executable imports

The static frontend graph, excluding tests and generated/reviewed plugin mirrors,
contains **no executable import cycles** after type-only imports are excluded.
Dynamic runtime behavior and generated plugin internals are outside that result.

Four strongly connected groups appear when type-only edges are included:

- Sidebar navigation config and its network/geography/update config files.
- Notification context helpers and the notification store.
- Workspace preference hook and appearance synchronization.
- Console view, output entries, export and presentation helpers.

These are not demonstrated runtime failures. They can be simplified by importing
existing shared contracts directly and, where needed, placing local view types in
an owning `types.ts` file. For example, `workspaceAppearanceSync.ts` can import the
existing shared preference contract instead of its hook's re-export. Avoid adding
new contract definitions for types that already exist.

### A4. Architecture checks are incomplete

The existing shared-layer test is useful, but it does not enforce the feature/app
rule or cross-feature interfaces. CI's required-file check is also not a complete
architecture validator.

After the session move, extend dependency tests to reject new upward imports. Add
explicit, documented compatibility exceptions rather than broadly ignoring all
feature violations. Treat reviewed plugin mirrors separately from host code.

## B. Files that warrant a focused split

Line counts are an audit snapshot, including blank lines. Size identifies review
candidates; responsibility and coupling determine whether a split is justified.

### Frontend

| Current file | Lines | Recommended separation |
| --- | ---: | --- |
| `pages/admin/nodes/AdminNodeDetailsPage.tsx` | 601 | Node loading/settings hook, tab config, overview/settings/tags views under `features/nodes`; page keeps route composition |
| `pages/admin/regions/AdminRegionsPage.tsx` | 499 | Region management hook, form and list components under `features/regions` |
| `pages/services/ServiceSoftwareChangePage.tsx` | 415 | Preview/confirmation/expiry operation hook and change form under `features/services/software` |
| `pages/admin/nodes/AdminNodeCreatePage.tsx` | 347 | Creation hook and node form, with shared geography selectors where behavior matches |
| `features/service-files/runtime/useRuntimeFileExplorer.ts` | 564 | Read/selection state versus mutation/upload coordination; preserve the existing queue as its single owner |
| `features/services/components/AdminServiceEditor.tsx` | 510 | Form sections plus editor state/mutation hook |
| `features/service-files/components/ServiceFileEditor.tsx` | 482 | Editor loading/save lifecycle and toolbar/view composition |
| `features/service-files/components/RuntimeFileExplorer.tsx` | 467 | Toolbar, listing and dialogs; keep transport in runtime hooks |
| `features/admin-settings/branding/hooks/useBrandingSettings.ts` | 461 | Draft/preview state versus persistence/history and asset operations |
| `features/services/workspace/ServiceWorkspace.tsx` | 418 | Workspace composition, action header and capability-dependent content |

There are smaller consistency issues in these areas, including duplicated local
node error extraction despite the existing shared API error helper. Consolidation
must preserve translations and safe user-facing error behavior.

The newly added generic plugin batch modules already follow the feature layout:
`batch/{api,components,model,test}`. `api/requestTimeouts.ts` is generic plugin
transport policy and belongs in the panel. The latest notification concurrency
fix belongs with its existing hook/store owner, not in `packages/types`.

### Backend

| Current file | Lines | Recommended separation |
| --- | ---: | --- |
| `modules/services/workspace/service-workspace.broker.ts` | 1,016 | Highest concentration: authorization/delegation policy, cached reads, operation dispatch/journal and agent result handling. Keep one facade and existing transport |
| `modules/nodes/nodes.service.ts` | 701 | Node administration, token/authentication operations, heartbeat/assigned-services projection; reuse existing token and heartbeat services |
| `modules/services/services.service.ts` | 696 | Egg assignment/pre-install rules, service creation/owner changes; preserve existing membership delegation |
| `modules/eggs/eggs.service.ts` | 622 | Version/import/availability transitions in the owning Egg domain |
| `modules/services/databases/service-databases.service.ts` | 584 | Database provisioning/credential lifecycle and host allocation orchestration; retain existing adapters and workspace modules |
| `modules/jobs/service-jobs.service.ts` | 577 | Reservation/submission versus job queries and transition coordination |

Other candidates are card metrics (544 lines), node network (542), notifications
(541) and artwork (513). They are second-stage candidates: a new folder for every
method would obscure ownership. In particular, broker locks, uncertain-outcome
handling and deferred authorization need behavior-preserving regression tests
before extraction. No second queue, node transport or Prisma pool is proposed.

### Installation tooling

`deployment/configurator/web/app.js` (702 lines) still combines substantial UI
state, rendering, readiness and deployment flow. Its existing `api.js` and
`form.js` are already separated. Further split rendering and operation coordination
inside this dependency-free configurator; do not force React/frontend imports
into host installation tooling. `deployment/updater/runner.cjs` (458 lines) is
another future extraction candidate, but preserve its standalone lifecycle.

## C. Shared contracts and Prisma

### Shared contracts

- Domain grouping and framework independence are correct in the inspected source.
- The public root exports notification alert modules directly, while
  `notifications/index.ts` exports only the original notification types/metadata/
  preferences. Move the alert re-exports into that domain barrel, then remove the
  redundant direct root declarations, preserving every public export and runtime
  name. Existing public-export tests should cover the change.
- Empty local `support-center` and `user-last-seen` directories contain no source.
  They are not plugin business contracts to move into the core package. Removing
  an empty directory would only be local housekeeping; Git tracks files, not empty
  directories.
- Do not move React props, pending-request state, Nest DTO decorators, Prisma
  entities, transport internals or plugin-owned contracts into this package.

### Prisma

The schema is already modular. Keep one generator/datasource, one client and the
ordered migration chain. No schema relocation or migration is needed for the
structural recommendations.

The current README omits these **18 existing model files**:

```text
models/identity/mfa.prisma
models/identity/login-methods.prisma
models/identity/credentials.prisma
models/infrastructure/addresses.prisma
models/services/database-workspace.prisma
models/services/invitations.prisma
models/services/operations.prisma
models/services/databases.prisma
models/services/presentation.prisma
models/services/transfers.prisma
models/services/software.prisma
models/services/sftp.prisma
models/services/schedule-authors.prisma
models/system/operations.prisma
models/system/mail.prisma
models/system/installation.prisma
models/system/configuration.prisma
models/system/alert-incidents.prisma
```

## D. Plugins, localization and tests

- The panel needs its generic plugin host, lifecycle, marketplace, SDK and reviewed
  build mirrors. Their presence does not mean canonical plugin implementation was
  accidentally left in the host. The local composition check passes against the
  current lock; it does not prove that the sibling plugin repository's latest HEAD
  has been published or synchronized.
- Plugin manifests, plugin-owned translations and business code remain authored in
  `tyravex-plugins`. Built-in PL/EN and generic extension validation stay in panel.
- Legacy `servers.json` locale filenames and the German-language test fixture are
  not an active legacy Server module. Do not remove them solely by filename.
  Minecraft server names, PostgreSQL server helpers and a WebSocket server are
  valid technical uses of the word.
- Found 861 files named as tests under the audited application/package/tooling
  roots. Only `scripts/plugins/composition.test.cjs` and
  `scripts/plugins/dependency-links.test.cjs` are outside a test-named directory.
  They form a working tooling exception. If moved into `scripts/plugins/test`,
  update root `test:plugins`, CI globs and relative fixtures together.
- Compatibility re-exports under shared UI/session are intentional public paths.
  Remove them only after canonical plugin consumers migrate together.

## E. Documentation corrections required

| Existing file | Required correction |
| --- | --- |
| `docs/architecture/frontend.md` | Remove current-tense claims about `DemoFileExplorer` and `features/servers`; correct the old admin services page path; describe actual i18n `model` ownership and identify the remaining thin-page/session exceptions |
| `docs/architecture/workspace-module-structure.md` | Extend the contract inventory for audit, branding, notifications, setup, panel updates, system settings and newer service subdomains; show notification barrel ownership accurately |
| `docs/architecture/account-module-structure.md` | Reflect actual activity/credential/auth/session ownership and distinguish current implementation from the proposed session move |
| `docs/architecture/repository-structure.md` | Refresh the dated inventory after the approved structural changes; document reviewed mirrors versus canonical plugin source |
| `apps/backend/prisma/README.md` | Add the 18 missing model files without changing schema or migration history |
| Plugin/notification owning READMEs | Document generic batch operation ownership, cancellation/unknown outcomes and the notification context generation introduced by the latest local fixes |

No missing relative Markdown **file targets** were found: 97 checked in the panel
set and 223 in the sibling documentation repository. Content accuracy still needs
the corrections above. Historical migration plans and validation reports must
retain their original outcomes rather than being rewritten as current evidence.
Current operator guides stay in the separate English `docs` repository; do not
copy them back into the panel or introduce `site/en` / translated duplicates.

## F. Proposed implementation order and approval scope

1. **Documentation only:** correct the current architecture and Prisma inventories;
   retain this audit as dated evidence and link it from the validation index.
2. **Session boundary:** move the single store behind a compatibility export,
   migrate host imports and add the missing dependency guard.
3. **Thin pages:** node details/create, regions, software change, one domain at a
   time, preserving routes, query parameters, permissions and unsaved-change guards.
4. **Workspace broker:** extract authorization and request/result handling in small
   steps, retaining one facade, locks, timeout policy and operation journal.
5. **Cross-feature interfaces and local types:** narrow network/artwork/file
   dependencies, normalize notification exports and reduce type-only reverse edges.
6. **Optional tooling consistency:** move the two script tests and update every
   invocation together; split the host configurator only with its isolated tests.

Do not combine all moves in one unreviewable change. After each stage, run the
relevant boundary/behavior tests, TypeScript, affected builds and `git diff --check`.
Database changes, Docker deployment, process restarts and Git publication are not
part of this proposed structural scope.

## Checks actually run for this audit

| Check | Result |
| --- | --- |
| Native source composition | PASS |
| Frontend shared dependency boundary | 1 test PASS |
| Shared public contracts/export/runtime tests | 30 tests PASS |
| Static frontend executable import cycles in the stated scope | None found |
| Relative Markdown file targets | 97 panel + 223 docs, none missing |

The full runtime suites were **not** rerun for this read-only architecture audit.
Their earlier results belong to the corresponding dated bug-fix reports. No
database operation, migration, Docker deployment, server/agent restart, Git commit,
push, reset or checkout was performed.
