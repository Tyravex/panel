# Global panel settings

This feature owns global configuration policy, its navigation and versioned editors.

- `overview`: permission-scoped configuration status and a compact category list.
- `accounts`: registration and default-role summaries alongside security policy views.
- `branding`: identity forms, expandable background/footer controls, live previews and draft summary. `personalization` mounts this workspace and links to theme management.
- `notifications`: alert rules and a password-confirmed, private delivery test.
- `search`: a localized index of field metadata. Never index configuration values or credentials.
- `system`: shared configuration queries, revision comparison, draft controls and field editors.
- `reset`: Owner-only reset planning and execution, displayed after maintenance policy.
- `users/default-role`: the existing separate default-role editor and API.

Category visibility does not grant access to every section inside it. Mount queries only when the corresponding section read permission is present. Configuration updates retain the existing expected-version check, change preview and password confirmation. Restoring a generic configuration version fills a draft; it does not save automatically.

`system/components/ConfigurationPreviewDialog.tsx` is the shared review flow for edits and activation. It keeps password confirmation outside the scrolling comparison using the optional footer of `shared/ui/dialog/Modal`. Presentation helpers compare alert rules by event identity, resolve names from the permission-scoped directory and retain unknown identifiers. Raw JSON stays collapsed and sensitive fields are redacted; the API preview and its original configuration version remain authoritative.

`notifications/management/components/AlertOverview.tsx` owns the overview draft controls. `AlertMonitoringRules.tsx` is reused by the read-only settings summary. Rule switches preserve thresholds and recipient policy, synchronize legacy failure flags, and never persist until the normal preview/password flow completes. A configured rule is displayed as paused when the global alert switch is off.

Branding uploads and writes are aborted when the account/session changes. Each asynchronous step must recheck the session before issuing the next request or updating the global branding cache. Reconnecting a configuration query must preserve an unsaved draft and its original CAS version; discard or an explicit successful save can adopt the new snapshot.

Branding history and storage are loaded only when their disclosures open. A branding
revision is previewed before explicit restoration, which persists a new revision
with the current `expectedUpdatedAt` token. Restoration is unavailable while a draft
is dirty. On a conflict, loading current settings preserves local fields and files;
the three-way merge adopts untouched remote fields and requires a choice for each
overlapping edit. Applying that reviewed merge only changes the draft, never saves it.
Storage cleanup requires confirmation and leaves every historical image protected.
Palette contrast checks belong to `features/themes`; they report specific color
pairs and do not claim that the entire interface conforms to an accessibility standard.

Operational results and actions belong to `features/admin-operations`. Diagnostics belong to `features/admin-diagnostics`. Official Egg catalog policy belongs to `features/eggs/settings`; none is duplicated inside this feature. Old URL aliases are maintained by `app/router/routes/admin/system.routes.tsx`.

Keep API contracts in `packages/types/src/system-settings`, localized panel copy in `shared/i18n`, and tests in the owning feature's `test` directories. German translations are maintained by the language plugin repository.
