# Notifications

Notification presentation, filters, grouping, account preferences and history live in `features/notifications`. Pages and navbar widgets compose these modules.

- The navbar bell keeps its normal color and always uses a red unread badge. Individual outcomes use green (success), red (error), amber (skipped/unknown) or blue (information), with a text status as well.
- Structured schedule notifications preserve the service ID/name, schedule ID/name, action, result and sanitized error code. Older messages remain supported. Links open the relevant service schedule history.
- `/notifications` uses owner-scoped server pagination (25 records per page) and filters for outcome, unread state, service ID and text. Cursor pagination orders by ID. Identical events are grouped within each local calendar day and visible page; reading a group marks its unread members. Legacy schedule records without a known schedule name are not merged across possible schedules.
- Exact localized timestamps are shown next to relative time. Original records remain stored individually.
- `/settings` includes success notification preferences. `GET/PATCH /notifications/preferences` uses authenticated user IDs and fixed keys `user:<id>:notifications:success` in the existing boolean settings store. No schema change is required. The default is enabled. Disabling success visibility affects the bell and unread counter, while errors, warnings and information remain visible and full history remains available. Saving a preference does not delete or mark notifications as read.
- Preference updates are bound to account/session identity; stale refreshes cannot overwrite a saved preference. Only boolean `showSuccess` is accepted by the settings API.
- Console logs are not filtered. A contextual note explains npm's SIGTERM output without treating unrelated failures or SIGKILL as normal shutdown.
