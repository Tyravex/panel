# Panel branding

Administrators manage branding in **Admin settings → Personalization → Panel branding**.
The overview links to dedicated branding and theme pages. `/admin/themes` redirects
to `/admin/settings/personalization/themes`; user theme selection remains in
**User settings → Appearance**.
Reading the form requires `settings:read`; saving and uploading require
`settings:manage`. Branding is global and independent of user-selected themes,
service artwork and account avatars.

## Behavior

- The instance name is used in navigation, account entry screens, dashboards,
  the footer and the browser title. Names contain 1–60 characters.
- An optional short name contains up to 24 characters and is used in the sidebar
  and mobile navigation. Full names remain in login, browser titles, footer and
  hover labels. A custom menu logo replaces the sidebar text.
- Fresh configurations prefill the short name with `Tyravex`, and Help,
  Documentation and Contact with the official GitHub issue tracker, documentation
  directory and organization profile. Dedicated reset buttons restore these
  defaults in the draft. Explicitly saved empty names/links remain empty; reading
  settings never refills them. Existing custom values are retained.
- Logos preserve their aspect ratio and are normalized to WebP within 1200 × 400.
- Icons are padded to a transparent square and normalized to PNG at 512 × 512.
  Public image requests also support 32 × 32 and 180 × 180 variants for browser
  and home-screen icons.
- Uploads accept single-frame PNG, JPEG and WebP files up to 5 MiB. The server
  fully decodes the source, bounds pixel count and output size, and strips metadata.
- Login backgrounds are normalized to WebP within 2560 × 1440. Administrators can
  set dimming from 0% to 90%; restoring the default image removes the background.
- Optional Help, Documentation and Contact links appear in the footer and on login.
  HTTP(S) URLs without credentials and root-relative panel paths are accepted;
  executable schemes, protocol-relative URLs and duplicate link kinds are rejected.
- Drafts are previewed locally. Images are uploaded only when the administrator
  saves; settings and their audit entry are committed in one transaction.
- A custom name automatically displays **Powered by Tyravex** in the footer and
  on the login screen. This is derived by the server, not an editable setting.
- Name, logo and icon can each be restored independently. Restoring the name
  removes the extra attribution when the name is Tyravex again.
- Conflicting writes are rejected. An administrator must reload settings before
  saving over another administrator's changes.

## Storage and deployment

Apply `20261125010000_panel_branding` and `20261125020000_branding_personalization`
with the normal reviewed migration process. The latter adds optional short-name,
background and link settings with defaults that preserve existing branding.
The migration creates only `PanelBrandingSettings`; it does not seed or modify
existing users, themes, artwork or services. No settings row is required until
the first save. A pending migration preserves public defaults while the admin
form reports that a database update is required.

Normalized assets are stored under `PANEL_BRANDING_DIRECTORY`, defaulting to
`local-data/panel-branding` relative to the backend working directory. This is
private persistent application storage, not a source directory. Back up both
the settings table and this directory. In multi-instance deployments, share the
asset directory across backend instances. Uploaded immutable assets are retained
when they are replaced or reset; resetting settings does not delete files.

Public reads use `GET /branding` and `GET /branding/assets/:kind/:hash`; they must
work before authentication. The frontend uses a separate public client so these
requests never trigger authentication refresh or logout. Asset URLs are based on
content hashes and support long-lived browser caching. Settings are cached for
30 seconds per backend process with concurrent reads coalesced. Active clients
refresh branding periodically and receive their own saved settings immediately.

Administrative endpoints are `GET/PATCH /admin/branding` and
`POST /admin/branding/assets/:kind`. Uploads use binary image bodies. Saving
requires the `updatedAt` concurrency token from the last read. Name, logo and
icon changes produce a `PANEL_BRANDING_CHANGED` administrative audit entry.
