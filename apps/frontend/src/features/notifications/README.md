# Notification center

`config/notificationSounds.ts` owns nine bounded local Web Audio presets. The shared `NOTIFICATION_SOUND_TONES` contract drives the existing selector and API validation; database migration `20261218140000_notification_sound_catalog` extends the same allowlist for account, administrative and service preferences without rewriting saved values. Previews require a user gesture and never send a notification. Live playback remains rate-limited and respects the resolved delivery policy.

`components/` contains the contextual bell inbox, event filters and shared account/service preference editor. `history/` provides paginated history. The main bell stays neutral and uses a red unread badge; event severity colors remain independent from personal/administrative scope.

`useNotificationRuntime` owns session-bound fetching, a single socket and content-free BroadcastChannel hints; `useNotifications` exposes actions and presentation preferences. A successful snapshot replaces old authorization results while retaining events that arrived during the request. New occurrences reopen unread state; delayed responses and acknowledgements cannot overwrite newer occurrences. Read groups are sent as one bounded batch.

Read/unread mutations capture the store's context generation and authorization
fingerprint. Audience changes, permission changes and runtime resets advance that
generation. A delayed completion cannot clear a newer operation's controls, inject
an error into another view or refresh a remounted runtime, even after returning to
the original audience. A sent mutation is not automatically repeated or undone.

`useNotificationDelivery` handles only live toast/sound delivery after the current account's preferences are known. Resolved server flags include service overrides. Email and Discord are server integrations, not browser requests. Sound is opt-in and requires a browser interaction.

`components/experience/` owns presets, sound controls, quiet hours and sample previews. Presets update a draft and never enable external providers. Quiet hours follow the selected IANA zone; selected ISO weekdays own the interval start, including overnight intervals. Equal start/end means 24 hours. Quiet hours suppress browser interruptions only, leaving inbox/history and external delivery intact. Privacy mode or the personal content preference removes resource details from toasts.

Presentation retains legacy event parsers and plugin-provided translations. Structured metadata controls scope and grouping identity. History dates refer to creation; the latest repetition is shown separately. Settings and navigation are localized through the existing shared i18n catalog.

`NotificationTimeline` shares compact event cards between the bell and history. The rail shows a single clock time, with full timestamps in details and calendar-day headings. Expanding details never acknowledges an event. Explicit menu actions retain occurrence-aware acknowledgement and permission filtering. Selected audience labels are not repeated on cards. Action menus stay inside the inbox dialog so keyboard focus does not dismiss the parent. Resource IDs are abbreviated in summaries and available in full with a copy action in details.

`lib/notificationPanelContext.ts` selects ADMIN only for `/admin` and its descendants. Scope tabs are intentionally absent. Personal history remains `/notifications`; guarded administrative history is `/admin/notifications`. The existing global policy page stays `/admin/settings/alerts`, linked only for `system:read`; personal preferences remain `/settings/notifications`.

The navbar starts the only runtime. `useAdministrativeAlertCount` reads its confirmed summary; mounting, collapsing or expanding the sidebar cannot issue requests or create a socket. `PanelSwitcher` displays the important administrative count only in the user panel. Zero is hidden, values above 99 are capped visually, exact counts remain accessible in the tooltip/name. Critical uses the semantic danger token, errors the warning token, with readable tinted backgrounds.

Summary snapshots are bound to account, session version and current permission fingerprint. Route switches change the socket context without reconnecting or acknowledging records. Authentication/authorization changes clear inaccessible cache; stale HTTP responses are discarded. Disconnect retains the confirmed aggregate; failed first synchronization remains unknown rather than zero. Reconnect/focus, remote session invalidations and a single visible-tab 30-second fallback reconcile HTTP state. Cross-tab messages contain only the string `changed`, never counts or event content.

Bell counts cover all authorized unread records. Personal display/delivery preferences still hide selected messages, so a bell can count records omitted from its current 200-message view. The inbox help explains this explicitly; history remains the complete paginated source. Administrative inbox visibility and the important administrative badge are independent of personal muting.

## Management 3.0

The administrative badge is a separate link to important unread administrative history;
its diagnostic notifications and superseded reminders never inflate the counter.
`/admin/account/notifications` edits the administrator's personal `administrative`
preferences. It does not edit the global policy at `/admin/settings/alerts`.

`NotificationPreferenceEditor` uses horizontal sections, a sticky sample preview and the
existing guarded save workflow. Category options preserve unlisted settings and allow
channel/severity inheritance. Provider readiness and RBAC remain server decisions. The
preview can show toast, center, email or Discord examples without persistence or sending.

`IncidentAcknowledgement` is an explicit action inside notification details. Expanding
details never acknowledges or reads a message. The server compare-and-swap version and
client account/session guards prevent a late response from modifying another account's UI.

Transient toast/sound claims store only account/revision identifiers with a five-minute
TTL. Visible tabs use Web Locks for atomic claims. Older browsers without Web Locks use
a best-effort storage fallback; it cannot provide strict atomicity across simultaneous
tabs. Hidden tabs never consume a visible tab's claim. History loading emits no sounds.

The existing global configuration editor embeds `admin-settings/notifications/management`
on both its main page and direct edit route. It reuses configuration revisions, comparison,
strict import/export validation and password confirmation. Recipient matrices show explicit
and inherited state without granting role permissions. The simulator makes no writes.
