# Account module boundaries

## Pages and routes

- `/profile`: one page containing profile image, personal details, sign-in identity, email verification and confirmed email changes, password and 2FA. `pages/profile` composes modules; it does not own preferences or upload transport.
- `/profile/sessions`: active devices and session revocation.
- `/settings/preferences`, `/settings/notifications` and `/settings/appearance`: dedicated preference pages using the same account layout.
- `/profile/activity`, `/profile/api-keys` and `/profile/ssh-keys`: account activity and credential management. Former `/settings/egg-tags` bookmarks redirect to preferences; user-owned Eggs are not exposed.
- Account navigation lives at the bottom of the main sidebar. `features/navigation/config/accountNavigation.ts` supplies destinations and labels to the sidebar and navbar. Pages do not render a second tab menu.
- Legacy `/profile?tab=appearance` and `/profile#service-appearance` links redirect to `/settings/appearance`; security and avatar bookmarks target anchors on `/profile`. Legacy `/settings?tab=...` links resolve to the matching dedicated page. Existing account/security endpoints remain compatible.

## Frontend ownership

```text
features/profile/
  account/{api,components,hooks}/
  avatar/{api,components}/
  security/{api,hooks,components}/
  credentials/{api,hooks,components,config,lib}/
  activity/{api,components}/
  config/profileRedirects.ts
features/user-settings/
  appearance/components/
  session/components/
  config/settingsRedirects.ts
features/navigation/config/accountNavigation.ts
layouts/account/AccountPageLayout.tsx
shared/ui/form/               # Reusable form cards and compact controls
features/notifications/
  api/                       # History and preference transport
  components/                # Reusable preference and notification UI
shared/ui/avatar/Avatar.tsx   # Image/fallback presentation only
shared/session/{api,model}/  # Current account state and preference transport
packages/types/src/account/  # Cross-application wire contracts
```

`shared/session/model/auth.store.ts` owns authenticated identity and session
generation. `app/store/auth.store.ts` is a compatibility re-export used by reviewed
plugins, not an independent store. `shared/session/model/user.store.ts` retains
language/presentation synchronization. Host features use the lower session entry
point, and an application test verifies that legacy consumers share its instance.

Frontend test files reside in `test` subdirectories near their owning module. Existing backend tests in module `test` folders remain in place; previously colocated module tests were moved into corresponding `test` folders. Relative imports and test mocks were adjusted together. No Git staging or destructive Git operations were used.

## Backend ownership

`modules/users/profile/profile-updates.ts` owns profile name validation/persistence. `UsersService.updateProfile` delegates to it for endpoint compatibility. `profile/avatar` separates the controller, persistence service, image decoder and scoped binary body parser. Password security and user preferences remain separate modules under `users/security` and `users/preferences`.

`packages/types/src/account` owns profile update/response, avatar response, notification preference/history and service appearance/session wire types. React state, component props, runtime validators and Nest DTO decorators remain local. The frontend user entity reuses the shared user contract while expressing serialized dates.

## Avatar storage and validation

Avatar upload is authenticated and uses only the JWT user ID. The endpoint accepts at most 5 MiB, decodes at most 16 million pixels, rejects SVG/unsupported or animated inputs, applies orientation, crops to 256 × 256 and re-encodes WebP without metadata. Output is bounded to 96 KiB and stored in the existing `User.avatar` field as a data URI. No new schema or filesystem storage is required. Authenticated removal clears that field. Avatar output is included in existing account responses; the client updates both existing account stores only if account/session identity still matches.

## Refactoring scope

The restructuring establishes account and settings boundaries and standardizes test locations across frontend modules and previously colocated backend module suites. Unrelated domain behavior, service data and existing uncommitted changes are preserved. Domain modules continue to own their implementation; shared types contain transport contracts, not business logic.
