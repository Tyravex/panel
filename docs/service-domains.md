# Service addresses and domains

The core `modules/domains` module owns reservations, service ownership checks,
DNS verification, provider reconciliation and per-service entitlements.
Frontend components live in `features/domains`; contracts live in
`packages/types/src/domains`.

## Initial configuration

The system is disabled by default. No real domain, DNS credentials or public
records are configured by the migration.

1. Open **Administration → Infrastructure → Domains** (`/admin/domains`).
2. Configure the node's public hostname and at least one public IPv4/IPv6 address.
   This is separate from the agent API/WebSocket address and listen interface.
   The node hostname's DNS is configured by the administrator at the DNS provider.
   The same endpoint form is available under the node's **Network / Ports** tab.
3. Add a hosting domain. Manual DNS works with any provider. Cloudflare automation
   requires its Zone ID and `DOMAIN_CLOUDFLARE_API_TOKEN` in the backend environment.
   Scope the token to zone read and DNS edit on the intended zones only. Restart
   the backend after changing its environment; never expose the token to browsers.
4. Enable the domain, allow user selection, then enable the system.
5. Optionally enable automatic assignment on one Cloudflare domain. This also
   includes existing configured Minecraft services with allocated ports.

No domain is activated just by entering a hostname. Manual records must match DNS;
custom domains additionally require the exact `_tyravex.<hostname>` TXT challenge.

## Service flow

The service header and workspace link to **Addresses and domains**. It is available
before installation as `/services/:id/domains`. Owners can reserve a hosting prefix,
connect a custom hostname, edit its display alias, choose a primary address, inspect
DNS instructions and request removal. They cannot edit provider credentials,
node endpoints, zones or plan limits. Service members are not implicitly owners.

**Change address** opens a replacement dialog. Reserving the replacement and
scheduling cleanup of the previous hostname are one transaction. A conflicting
name or worker lease leaves the previous reservation unchanged. The replacement
must have the same address type, respects quotas and receives a fresh TXT challenge.

Custom domains keep their TXT challenge in place for periodic re-verification.
The user configures DNS at their existing provider; registrar credentials and
nameserver delegation are not required.

Minecraft Java records use the actual node-bound `ServicePortAllocation`, not a
hard-coded external port. A/AAAA records point to the public endpoint; SRV targets
the same hostname and allocated TCP port. These records are DNS only. Ordinary
Cloudflare HTTP proxying is not a Minecraft TCP proxy.

This release does not create HTTP reverse proxies or issue TLS certificates.
Outbound-only Discord/Telegram bots do not need incoming domains. Web dashboards,
webhooks, arbitrary game protocols and multiple incoming ports require their own
routing/port allocation adapters; a domain label alone does not enable them.

## Reliability and cleanup

* Normalized hostnames are globally unique, including temporarily retained names.
  Node endpoint hostnames cannot be reserved as service hostnames.
* The settings/service locks serialize namespace and quota checks. PostgreSQL
  constraints enforce hostname uniqueness and one primary address per service.
* A periodic worker claims persisted three-minute leases. Checks are retried after
  five minutes; manual checks are rate-limited to thirty seconds per address.
* Cloudflare requests use its fixed HTTPS API, bounded timeouts and no redirects.
  Every record carries `tyravex-domain:<id>`. Foreign records are never adopted,
  overwritten or deleted. Partial writes are discovered on retry via this marker.
* Deletion enters `REMOVING`. Provider failures retain the reservation. Manual
  hosting DNS must be absent before release; external custom DNS remains the
  user's responsibility. Released names remain reserved for the configured
  cooldown (default seven days) before being purged.
* Automatic assignment respects prior managed-address audit history, so removing
  an address does not recreate it after cooldown. Removing an audit history record
  is not a supported way to re-enable assignment; assign a new address explicitly.
* Stopping/restarting the service does not release its address. No expiry or billing
  suspension handler deletes DNS. Service deletion is restricted until domain
  cleanup and retention finish, protecting against abandoned DNS records.
* Changing a service's node, Egg or allocated Minecraft port requires removing its
  managed hostnames and completing DNS cleanup first. This prevents stale managed
  DNS from routing traffic to a port subsequently assigned to a different service.
* Turning the system off blocks new reservations/checks; already published DNS
  records remain in place. Pending removals continue to be processed.

## RBAC and future billing integration

`settings:read` plus `node:read` opens domain administration. Settings and zone
mutations require `settings:manage`. Endpoint mutation requires `node:read` plus
`node:manage`. Administrative service-domain access requires `service:read:any`
plus `service:manage:any`. Owner APIs always constrain the service to the JWT user.

`GET/PATCH/DELETE /admin/services/:id/domains/policy/entitlements` exposes inheritance
and overrides. The admin service-domain page provides the same controls.
Entitlements contain managed/custom limits, custom-domain availability and allowed
zone IDs. An empty zone list means all enabled, user-selectable zones. Lower limits
prevent further reservations and do not delete existing domains. Global custom
domain disabling remains an administrator-wide restriction.

A billing plugin should call the exported core service or authenticated APIs after
its payment/order state is committed. It must not write DNS or domain tables
directly. Payment/order idempotency and checkout reservations belong to the future
billing/provisioning module, not the DNS adapter. There is no payment plugin or
checkout flow added by this change.

Cloudflare API reference:
https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/
