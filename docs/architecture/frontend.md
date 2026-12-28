# Frontend module structure

Stack: React, TypeScript, Vite, Tailwind and react-i18next.

## Responsibilities

| Layer | Responsibility |
|---|---|
| `app/` | Application initialization, routing and access guards |
| `pages/` | Thin route components that compose features |
| `features/<domain>/api/` | Typed calls through `shared/api/client` |
| `features/<domain>/hooks/` | Fetching, state and business orchestration |
| `features/<domain>/components/` | Domain-specific UI |
| `features/<domain>/lib/` | Pure domain transformations and validation |
| `entities/` | Shared domain representations where needed |
| `widgets/` | Larger compositions across features |
| `layouts/` | Layouts and navigation shells |
| `shared/` | Generic UI, API client, i18n and utilities |

**Allowed dependency direction:** `app/pages -> widgets/features/entities/shared`; `widgets -> features/entities/shared`; `features -> entities/shared`; `entities -> shared`; `shared -> no higher layer`. Avoid feature-to-feature coupling and circular imports.

The services module groups its APIs, hooks and views by capability. Route components
such as `pages/admin/services/AdminServicesPage.tsx` compose the owning feature.
Node details/creation, region management and software changes follow the same rule;
their request and form lifecycles live in feature hooks.

## Session ownership

`shared/session/model/auth.store.ts` owns the single authenticated account and
session generation. Host features import this lower-layer module. The former
`app/store/auth.store.ts` entry point re-exports the same store for reviewed plugin
compatibility; it must never instantiate a second store. The existing user store
owns language/presentation preferences and is not another authentication authority.
Dependency tests reject feature imports from `app`, `pages` or `widgets`.

`entities/service/model` owns the frontend service representation and shared
access context. Artwork and file features consume this entity interface rather
than importing workspace implementation. Existing service access paths re-export
the same context; a compatibility test checks that old providers constrain new
consumers. Section-to-permission navigation remains in the workspace feature.

Both legacy `features/services/access/ServiceAccessContext.ts` and `.tsx` entry
points remain available because existing Vite module graphs can retain either
resolved URL during a move. Both forward the same entity context and permission
hook; neither creates state. The compatibility regression loads both explicit
extensions and checks object identity as well as provider permission behavior.

Shared service workspace transport, formatting, identity invalidation and profile
classification/icons also live under `entities/service/{api,lib,model,presentation}`.
File and artwork features use these interfaces without importing workspace internals.
The former feature API paths remain compatibility re-exports. Navigation sections,
game-specific screens and software-change flows stay in their owning features.

## Footer ownership

- `widgets/footer/ui/Footer.tsx` composes the full panel footer. Consumers import its public entry point `@/widgets/footer`.
- `shared/ui/footer/` owns `FooterContent`, `FooterCopyright`, `FooterAttribution` and `FooterLinks`. Authentication layouts, setup and branding previews reuse these components without importing a widget into a feature.
- `packages/types/src/branding/branding-attribution.ts` defines the single personalization rule shared by the backend and frontend. Custom panel/short names, logos, icons and login backgrounds require attribution. Default branding does not.
- Copyright uses `common.copyright` and the current year. Attribution is additional, with the Tyravex name emphasized. Layouts own footer positioning, so short pages place it at the bottom and long pages keep it after their content.
- The dependency-free host configurator cannot render React components. Its translation response reuses `common.copyright` from the same core locale files, and it serves the canonical setup layout stylesheet.

## Localization

Use the existing `shared/i18n/locales/pl/` and `en/` resources with `useTranslation()`. Add matching German keys in the language plugin repository; preserve existing keys and Polish plural forms. Do not introduce independent translation JSON files in feature folders.

Language discovery endpoints belong to `shared/i18n/api`; discovery state and
availability synchronization belong to `shared/i18n/model`. `LanguageSelect` owns
dropdown presentation and keyboard dismissal. Authentication and navbar callers
retain their different persistence rules. Built-in PL/EN resources stay in the
panel; German resources are supplied by the language plugin.

## Dialog and administration ownership

- `shared/ui/dialog/DialogFrame.tsx` owns portals, focus restoration, keyboard containment, Escape handling and scroll locks, including nested dialogs. `Modal`, `ConfirmDialog` and domain dialogs compose it.
- `useConfirmation` resolves only an explicit confirmation as accepted. Cancellation, duplicate requests and component unmounts cannot authorize an operation. Domain-specific validation and API guards remain in the owning feature.
- Node and location pages supply actor permissions and geography lookup functions. Their feature hooks own loading and mutations; components own rendering. Settings layouts also receive permissions from route composition rather than importing application state.
- Marketplace repository mutations belong to `useMarketplaceRepositoryManager`; the creation form, list and shared repository status badge have separate components.
- `features/service-files` owns `ServiceFileEditor`, `FileTransferWidget` and
  `RuntimeFileExplorer`. Runtime hooks own file transport and queues. The unused
  demo explorer and `features/servers` adapters have been removed.
- Component props and form state remain local to their feature. Only contracts genuinely shared by applications belong in `packages/types`.

### File workspace and branding

`service-files/runtime/useRuntimeFileExplorer.ts` composes listing, selection and
dialogs. `useRuntimeFileTransfers.ts` owns clipboard, drag/drop, uploads and move
history. It receives the explorer's existing `useRuntimeFileQueue` instance, so all
mutations share the same lock, progress and session-generation checks.

`service-files/editor/useFileEditorSession.ts` owns drafts, save state, unsaved
navigation and private-file masking. `fileEditorLanguage.ts` owns editor language
selection; `components/ServiceFileEditor.tsx` renders the UI and keys the session
by source revision. Do not share a draft across different files.

`admin-settings/branding/hooks/useBrandingSettings.ts` coordinates loading, save
and revision restoration, including cancellation and compare-and-swap tokens.
`useBrandingDraft.ts` owns local fields and explicit conflict merging;
`api/uploadBrandingImages.ts` uploads images sequentially and rechecks the account
before starting the next request. The public hook API remains unchanged.

The dependency-free host configurator uses `deployment/configurator/web/view.js`
for DOM rendering. `app.js` retains requests, plan invalidation, installation
locks, polling and listener cleanup. Views receive live state and translated
text; they do not own credentials or start installations.

## Migration cautions

- Inspect current local consumers before moving a component; do not assume legacy routes are still active.
- Preserve explicit compatibility adapters until their consumers are migrated. New service code uses service terminology.
- Update imports and owning tests with each move, then run type checking, relevant tests and the frontend build. Follow the user's current Git authorization when recording changes.
