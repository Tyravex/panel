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

The existing services module is the model for future work: `features/services/{api,components,hooks,lib}` and a thin `pages/admin/AdminServicesPage.tsx`.

## Footer ownership

- `widgets/footer/ui/Footer.tsx` composes the full panel footer. Consumers import its public entry point `@/widgets/footer`.
- `shared/ui/footer/` owns `FooterContent`, `FooterCopyright`, `FooterAttribution` and `FooterLinks`. Authentication layouts, setup and branding previews reuse these components without importing a widget into a feature.
- `packages/types/src/branding/branding-attribution.ts` defines the single personalization rule shared by the backend and frontend. Custom panel/short names, logos, icons and login backgrounds require attribution. Default branding does not.
- Copyright uses `common.copyright` and the current year. Attribution is additional, with the Tyravex name emphasized. Layouts own footer positioning, so short pages place it at the bottom and long pages keep it after their content.
- The dependency-free host configurator cannot render React components. Its translation response reuses `common.copyright` from the same core locale files, and it serves the canonical setup layout stylesheet.

## Localization

Use the existing `shared/i18n/locales/pl/` and `en/` resources with `useTranslation()`. Add matching German keys in the language plugin repository; preserve existing keys and Polish plural forms. Do not introduce independent translation JSON files in feature folders.

Language discovery endpoints and availability hooks belong to `shared/i18n/{api,hooks}`. `LanguageSelect` owns the dropdown presentation and keyboard dismissal; authentication and navbar callers retain their different persistence rules. Built-in PL/EN resources stay in the panel; German resources are supplied by the language plugin.

## Dialog and administration ownership

- `shared/ui/dialog/DialogFrame.tsx` owns portals, focus restoration, keyboard containment, Escape handling and scroll locks, including nested dialogs. `Modal`, `ConfirmDialog` and domain dialogs compose it.
- `useConfirmation` resolves only an explicit confirmation as accepted. Cancellation, duplicate requests and component unmounts cannot authorize an operation. Domain-specific validation and API guards remain in the owning feature.
- Node and location pages supply actor permissions and geography lookup functions. Their feature hooks own loading and mutations; components own rendering. Settings layouts also receive permissions from route composition rather than importing application state.
- Marketplace repository mutations belong to `useMarketplaceRepositoryManager`; the creation form, list and shared repository status badge have separate components.
- `features/service-files` owns `ServiceFileEditor`, `FileTransferWidget`, `RuntimeFileExplorer` and the separate `DemoFileExplorer`. Demo toolbars, file lists and details do not implement transport operations. Legacy exports under `features/servers` are compatibility adapters only.
- Component props and form state remain local to their feature. Only contracts genuinely shared by applications belong in `packages/types`.

## Migration cautions

- Inspect current local consumers before moving a component; do not assume legacy routes are still active.
- Preserve explicit compatibility adapters until their consumers are migrated. New service code uses service terminology.
- Update imports and owning tests with each move, then run type checking, relevant tests and the frontend build. Follow the user's current Git authorization when recording changes.
