# Notification boundaries

The event producer owns its audience, category, severity and public resource metadata. `packages/types/src/notifications` defines the shared contract and legacy classification. Audience is never inferred from the recipient's role: an administrator can also receive personal events. Plugin event semantics stay in the plugin repository.

`NotificationsService` persists history and optional deduplication in a transaction. The email delivery port adds an encrypted durable task on the same connection. No SMTP request runs inside an HTTP transaction. Direct transactional producers must call this port before committing, then emit WebSocket messages only after commit.

Account preferences use the `account` scope; per-service preferences belong to the same user and either inherit or override account settings. Compare-and-swap versions prevent silent overwrites. Cookie mutations require a trusted Origin. Delivery preferences never grant resource access and never delete history.

Severity masks apply to every opted-in delivery channel. Sound, quiet hours and title-only toast settings are presentation preferences; a service's resolved options travel with WebSocket/inbox delivery flags. The shared validator bounds local sound choices, volume, weekdays and IANA timezones. The additional JSON constraint migration extends existing rows without rewriting their choices. Quiet hours never silently defer email or webhook delivery.

HTTP history, inbox, read operations, WebSocket and email each enforce current access. Administrative events require the relevant resource permission. Batch reads compare occurrence counts, so a new repetition cannot be acknowledged by an older request. Inbox preference resolution uses one account lookup and one scoped query instead of a query per row.

Email is dispatched by the existing system worker and rechecks recipient, permissions, source preferences and provider readiness. It sends a neutral localized link, without raw event payloads. SMTP failure alerts cannot queue their own email. Discord remains an optional plugin and handles its own consent compatibility.

Tests are grouped under `test/` and `delivery/test/`. Database tests require the isolated database guard; run them through `test:database:temporary`. Never point that runner at a deployed panel database.

## Panel context and counts

`GET /notifications` defaults to the personal context; the administration UI explicitly requests `audience=admin`. History retains its existing endpoint and authorized legacy `all` query for compatibility. The new administration route reuses the same history component. A context is a presentation choice, never an authorization grant.

`summary/NotificationSummaryService` counts unread database rows in one parameterized SQL statement. It applies recipient ownership, the shared event permission catalog and current service membership in that statement. Administrative counts are `null` without the relevant grants. `importantUnread` is exactly `errorUnread + criticalUnread`; warnings, resolved/read incident state, card grouping and occurrence totals cannot inflate it. Muting delivery does not suppress this administrative safety indicator. The aggregate is independent of the 200-row inbox limit.

`realtime/` contains content-free invalidations and fresh socket session authorization. Each existing socket selects PERSONAL or ADMIN; full payloads are sent only for its selected context after current permission/resource checks. Read/unread changes, role edits and membership changes publish invalidations after successful writes/commit. The client refetches authoritative counts instead of incrementing local counters. Other sessions receive an invalidation, not another panel's content. The bus is process-local; existing multi-process deployments also reconcile via the bounded HTTP fallback. This change does not add a distributed Socket.IO adapter.

The socket handshake uses the existing `CORS_ORIGIN` allowlist at request time rather than a fixed development URL. Cookie/session authentication remains mandatory independently of Origin checks.

`PATCH /notifications/unread-batch` uses the same recipient checks, current access checks, origin protection, bounded IDs and occurrence compare-and-swap as `read-batch`. Reading does not resolve an incident; marking unread does not reopen a resource fault. Legacy single/all read endpoints remain guarded and compatible.

Migration `20261218060000_contextual_notifications` permits the additive `critical` severity in rows/preferences and indexes the aggregate's recipient/read/audience/severity predicate. It does not reclassify existing errors or rewrite history. Deploy the migration before new application code. For rollback, retain the additive schema and revert only this change in code; do not restore the old severity constraint while critical rows exist. Do not use a database reset.

## Stable incidents and delivery attempts

Migrations `20261218070000` through `20261218130000` add source/delivery revisions,
canonical reminder references, administrative preferences, acknowledgements, escalation
receipts, delivery attempts, diagnostic flags and retention indexes. Apply these before
deploying this code. Existing notification IDs, content, read flags and creation timestamps
are preserved. Historical duplicate reminders remain available in history through
`supersededById`; only the active inbox collapses them.

Incident delivery uses a stable recipient/episode key and a monotonic source revision.
Retrying the same revision is a no-op, including after the recipient has read it. An
unread reminder updates the existing row. A later error or critical reminder after reading
creates one fresh unread row and retains the previous read receipt in history through
`supersededById` and `relatedNotificationId`. Other severities keep their previous behavior.
A row lock coordinates renewal with concurrent read actions; the existing canonical
incident index is preserved without a schema change. A recovered resource ends the episode;
a later outage receives a fresh incident ID. Recovery does not silently mark history read.
Producer coordination and delivery guards use the same PostgreSQL advisory lock namespace.

`access/notification-recipient-access.service.ts` re-evaluates current selectors and RBAC
for reads, counts, mutations and pending delivery. Changing a role does not rewrite
history, grant resource access or replay old notifications. Administrative preferences
use `administrative`; personal and service scopes retain their previous semantics.

`delivery/notification-delivery.repository.ts` owns unique email/revision records and
leased attempts. Recovery processes at most 250 expired leases per transaction. An
ambiguous provider outcome becomes `DELIVERY_RESULT_UNKNOWN`, never an automatic retry.
Only proven pre-dispatch failures can be retried through the guarded management API.
Provider acceptance is distinct from reading or acknowledging an incident.

Diagnostic notifications use `isTest` and `testChannel`, target only their initiating
administrator and do not enter incident escalation or important-alert counts. Retention
is disabled by default; cleanup protects active incidents, unread notifications, pending
deliveries and referenced history. It never uses the audit-log retention setting.
