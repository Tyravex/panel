# Administrative alert ownership

`system-alert-incidents.ts` owns infrastructure incident state. An observation and its queued `SYSTEM_ALERT` task commit in one transaction under a source-specific advisory lock. Repeated unhealthy observations increment the incident count, while only the configured reminder interval creates another notification. A confirmed healthy observation resolves an existing incident; disabled or failed collectors must not report recovery.

`system-alert-delivery.ts` rechecks the current rule, incident revision, account state and permissions when consuming a task. The configured audience and the event's resource permission must both match. Shared notification metadata supplies categories, severity and resource links; queued payloads are reduced to public metadata before persistence.

The notification module owns per-account/service preferences and delivery channels. Gateway delivery and the email outbox are host concerns. Discord is implemented by its plugin, which rechecks preferences and permissions at enqueue and delivery. A disabled channel suppresses delivery without deleting notification history.

Unit tests cover deduplication, cooldown, confirmed recovery, superseded tasks, permissions and safe payload projection. The database test uses only an explicitly isolated integration database and verifies concurrent collectors plus rollback of a failed outbox insert.

## Alert management

The existing versioned `alerts` configuration contains the optional `management` policy.
Null retains legacy recipient/threshold behavior. The shared contracts and pure policy
functions in `packages/types/src/notifications` are used by delivery, access filtering,
the simulator and the Discord plugin. Role IDs, account IDs, permission selectors and
non-nested groups form a union, followed by exclusions and current resource access.
Mandatory selection retains a center entry; it does not bypass external-channel consent.

`management/` owns bounded state/directory queries, no-write simulation, acknowledgement
compare-and-swap and guarded delivery history/retries. Global configuration still uses
the existing revision, import/export, password confirmation and audit workflow. Unknown
references and invalid policy shapes are rejected before saving.

Acknowledgement is shared across administrators but independent of each recipient's read
flag and resource health. `incidents/alert-escalation-collector.ts` uses durable unique
episode/step receipts, runs only active configured steps and stops on confirmed recovery.
Silences preserve monitoring/history; maintenance suppresses only the configured expected
node outage. A complete database or Redis outage requires external monitoring.

The host retains its durable SMTP attempts. The optional Discord plugin retains its own
delivery/retry history and exposes a bounded readiness hook without exposing webhook URLs.
No external provider is enabled by editing a matrix or selecting a recipient.
