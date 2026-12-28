# Shared frontend modules

This layer contains reusable controls, transport, session state and infrastructure. It must not import `features`, `widgets`, `pages`, `app` or `entities`. Feature-aware composition belongs to the application or the owning feature.

| Directory | Responsibility |
| --- | --- |
| `api` | Shared HTTP client and session recovery transport |
| `branding` | Panel branding context, defaults and public asset URLs |
| `config` | Instance defaults and generated build metadata |
| `i18n/api` | Language catalog and resource requests |
| `i18n/config` | Built-in resource validation |
| `i18n/model` | Language persistence, availability and synchronization |
| `i18n/plugins` | Generic validation and registration of plugin resources |
| `i18n/locales` | Built-in English and Polish resources; manifest paths remain stable |
| `lib` | Generic errors, permission matching and unsaved change registration |
| `privacy` | Privacy mode state, helpers and presentation |
| `session` | Current account state and preference persistence |
| `ui` | Reusable controls grouped by responsibility |

Place tests under the owning module's `test` directory. Tests requiring application composition may live with the application provider instead. Plugin-aware administration access belongs to `features/navigation`; plugin translation composition belongs to `app/i18n`.

`session/model/auth.store.ts` owns authenticated identity and session generation.
The legacy application store path re-exports this instance for reviewed plugins.
Host features import the shared owner directly; the separate language/presentation
store remains responsible for preference synchronization.

Native plugin packages still use the public compatibility entry points `ui/Modal`, `ui/InfoTip`, `store/user`, `lib/getApiErrorMessage` and `i18n/functionalPluginResources`. These files only re-export the owning module. Preserve them until plugin packages migrate together; never edit generated plugin mirrors to relocate imports.

The generated `config/panel-build.ts` and locale manifests retain their locations because deployment and translation tooling consume them.
