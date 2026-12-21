# Service transfers

Administrative node migration is separate from changing a service owner. Public
routes require both `service:read:any` and `service:migrate:any`. Service members
cannot submit node addresses, agent URLs, environment values or raw migration steps.

- `transfer-preflight.ts` inspects both agents and builds an expiring plan without
  changing node resources or allocating ports.
- `transfer-plan.service.ts` confirms the plan, reserves destination ports and
  handles explicit cancellation/recovery requests.
- `transfer-transport.service.ts` binds each encrypted RPC to a node session and
  reconciles uncertain delivery with a durable agent receipt.
- `transfer-copy.ts` streams bounded chunks. Progress commits before chunk records
  are removed. A target checksum and completed restore precede cutover.
- `transfer-cutover.ts` changes the node, port group, software snapshot, SFTP grants
  and domain reconciliation state in one database transaction.
- `transfer-activation.ts` waits for agent ownership authorization, not merely an
  open WebSocket. A persisted activation marker can reconcile a lost final response.
- `transfer-worker.service.ts` owns the durable lease and orchestrates these steps.

`UNKNOWN` retains the reservation. It never schedules a second migration or silently
retries an uncertain data operation. Before cutover, cancellation discards only
destination resources carrying the exact transfer label and releases the source
fence. After cutover, recovery completes activation; it never switches back blindly.
Confirmed or uncertain cleanup may be retried explicitly because cleanup validates
resource labels and never deletes the original source volume.

The additive migration is `20261221010000_service_transfers`. Older installations
remain usable while this feature reports that its migration is required. Tests live
in `test/`; database suites must use the disposable PostgreSQL runner.

See the central documentation repository for operator instructions:
`administration/service-transfers.md`.
