# Panel appearance

## Administration

The overview at `/admin` reads actual database counts and node connection timestamps. Every section is filtered by the caller's RBAC permissions. Installation status is independent of application runtime. Host CPU/RAM telemetry is not inferred from connection status. No recent operations or quick actions are included.

Only users with `egg:import` may submit/import Egg definitions. Ordinary users can select definitions made available by administrators. `egg:read` protects the personal administrative Egg list.

## Themes

`/admin/themes` requires `settings:read`; changes require `settings:manage`. Tyravex, Midnight and Graphite are initialized by the visual-system migration. Users select a published, selectable theme in their profile. A null selection follows the administrator default. Preferences are stored per account.

Built-in and plugin palettes are immutable; clone them to create an editable custom theme. The core Tyravex theme cannot be hidden. If a selected theme or its plugin is disabled or removed, the published panel default is used, with a built-in Tyravex palette as the final fallback. An active session refreshes availability every minute.

Theme plugins use the existing ZIP installer and lifecycle. Manifest type `theme` accepts 1–12 named palettes, eleven six-digit hexadecimal colors and an integer radius from 0 to 24. Arbitrary CSS, scripts, resources and layout replacement are rejected. Plugin themes start unpublished; an administrator publishes them on the Themes page.

Theme sources belong to the separate `tyravex-plugins` repository. Aurora lives in `themes/aurora/` there (`../tyravex-plugins/themes/aurora/` relative to the panel workspace). Its manifest owns the English plugin name and description plus EN/PL/DE presentation. The panel retains the theme contract, installer, lifecycle and their tests; it does not bundle the Aurora palette.

From the plugin repository, run `node scripts/theme-plugin.cjs build --theme aurora` to create `dist/tyravex.theme.aurora-1.0.0.zip` and its SHA-256 file. Use `verify-archive` instead of `build` to check an existing package without overwriting it. Upload the ZIP through the plugin installer, then make the palette available from Themes. Building a local package does not install it or publish it to the Marketplace.

## Artwork

`/admin/artwork` is the administrator library, protected by the same settings permissions. Upload PNG, JPEG or WebP up to 5 MiB. The server fully decodes the image, rejects animated/unsupported inputs, caps decoded pixels and re-encodes to WebP without source metadata. Images are stored by SHA-256 under `ARTWORK_DIRECTORY` or `local-data/artwork`, outside the public web root. Back up this directory together with the database.

Upload an asset, then create an artwork choice containing a banner, fallback icon, or both. Several choices can be assigned to a category, Egg family, Egg profile or individual service. Egg targets include repository identity, preventing a community definition from overriding an official Egg with the same key. Assignments survive version changes within the same Egg family.

Automatic precedence is service → Egg profile → Egg → category → built-in gradient/icon. A user's explicit eligible choice takes priority. Disabled or no-longer-eligible selections fall back automatically. A real Discord/Telegram avatar remains preferred over the artwork fallback icon. Users choose eligible artwork on the service configuration page; uploads and assignments remain administrative operations.

Private asset reads require authentication and either settings read access or a matching assignment for an owned service. The dashboard loads artwork selection in one batch; it does not contact the Agent.

## Validation

Test coverage includes Egg submission RBAC, theme token and package validation, default fallback, account isolation, service ownership and image decode validation. The migration preserves the existing partial unique index protecting active schedule execution.
