# Account settings

`/profile` opens account details by default. `?tab=security` contains password changes; `?tab=appearance` contains published themes and service appearance preferences. Existing `/profile#service-appearance` links continue to open the appearance section. Top navigation uses the shared unsaved changes guard.

The navbar account dialog links directly to each section. Built-in role names and all interface labels use PL/EN translations; custom role names remain administrator-defined. Escape restores focus to the trigger, and navigation closes the dialog.

`PATCH /user/security/password` requires authentication and the existing Redis-backed attempt limiter, with a separate account-scoped key namespace (20 attempts per 15 minutes). It accepts only `currentPassword` and `newPassword`. The new password must have at least 12 characters and fit within bcrypt's 72-byte UTF-8 limit; passwords are never trimmed.

The server verifies the current password, rejects reuse, hashes the replacement and updates it using compare-and-swap. Password update, revocation of all existing account sessions and a credential-free audit event share one database transaction. Only after success are authentication cookies cleared. The frontend clears its account state/cache and returns to the sign-in screen with a translated confirmation.

Password changes themselves require no schema migration. Automated tests use synthetic credentials and mocked persistence; no actual account password is changed during validation.

## Inactivity timeout

The Security tab also offers disabled (default), 15 minutes, 30 minutes, 1 hour and 4 hours. The migration `20261119010000_session_idle_timeout` adds `User.sessionIdleMinutes` and `Session.lastActivityAt`, with a closed database constraint for accepted values. Existing preferences stay disabled; session expiry remains limited to seven days.

`GET/PATCH /user/session-timeout` handles the authenticated account preference. `POST /auth/activity` advances only the session identified by the verified access token. Access-token validation and refresh both reject idle-expired sessions. Ordinary API requests, polling, WebSocket traffic and statistics do not change `lastActivityAt`. Expired sessions are revoked; changing the preference cannot restore them. Changes to the preference revoke other sessions that have already exceeded the previous or newly selected limit.

The browser reports trusted pointer, keyboard, wheel or touch activity from visible tabs, coalesced to at most one heartbeat per 15 seconds per active tab. Confirmed server activity and preferences synchronize through BroadcastChannel and storage events. Delayed snapshots cannot replace newer confirmed activity. A warning appears in the last minute; “Stay signed in” sends explicit activity. The browser also checks the deadline after sleep, while backend enforcement remains authoritative. Changes are audited without credentials.

## Expired sessions

The frontend installs shared API session recovery before rendering. A protected request returning 401 triggers one `/auth/refresh` call shared by concurrent requests, followed by at most one replay per request. Late 401 responses from before a successful refresh reuse that recovery. Failed login/logout requests are excluded. A rejected refresh or a replay still returning 401 clears the in-memory account and redirects to sign-in with a translated session-expired message. Delayed responses from a different account/session are never replayed.

Temporary refresh network/server failures do not sign out the account. React Query does not retry authorization failures. Theme selection and the root theme provider use one query configuration, a shared cache and polling that stops on errors. Workspace appearance changes remain local if account persistence fails and can be saved again after signing in.
