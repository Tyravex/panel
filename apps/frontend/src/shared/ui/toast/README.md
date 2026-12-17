# Panel toasts

Use `toast` from `@/shared/ui/toast` rather than importing Sonner in a feature.
`PanelToaster` is mounted once inside the application providers, so the active theme
and language apply to every notification. The app provider clears notifications
when the account or authenticated session changes.

- Use one explicit operation ID for `loading` and its `success` or `error` outcome.
- Identical notifications without an ID share a deterministic identifier.
- Include a service `context` when available; the card displays its name and short ID.
- Keep addresses, credentials and raw API errors out of titles and descriptions.
- Only offer actions the user can safely repeat. A retry must reuse the operation ID.
- Preserve form errors inline: a short-lived toast is not the only error explanation.

Sonner owns stacking, animation and swipe dismissal. `useToastLifetime` owns the
only expiry timer, including overlapping hover, keyboard focus and document
visibility pauses. Default lifetimes are four seconds for success/info, six for
warnings and eight for errors. Loading notifications remain until replaced or
dismissed.

Floating widgets register their bounds with `useToastObstacle`. The viewport
places notifications above them and limits the visible stack to available space.
This avoids document-wide observers and keeps the navbar available.
