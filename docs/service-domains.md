# Service network and domains

`modules/domains` owns domain reservations, ownership checks, verification,
provider reconciliation and per-service entitlements. The frontend lives in
`features/domains`; contracts are in `packages/types/src/domains`.

## Configuration

The system starts disabled. No public domain, provider token or DNS record is
created by migrations.

1. Configure a connection host and port pools under **Infrastructure → Network → Addresses / Ports**.
   Local game testing does not require public DNS.
2. For public domains, configure that node's separate public DNS endpoint in the
   address editor. Provide a public hostname and IPv4/IPv6; configure the node hostname
   with your DNS provider. This is separate from the agent API address.
3. Open **Administration → Infrastructure → Network → Domains and subdomains**. Hosting domains, DNS
   providers, Egg rules and diagnostics have separate tabs.
4. Add a hosting domain. Manual mode works with any provider. Cloudflare
   automation requires a Zone ID and backend `DOMAIN_CLOUDFLARE_API_TOKEN`,
   scoped to zone read and DNS edit. The UI never receives the token.
5. Enable the hosting zone and user selection, then enable the domain system.
   Optionally choose a Cloudflare zone for automatic assignment.

The DNS providers tab offers separate entry points for a Cloudflare hosting domain
or manual DNS with another provider. Cloudflare setup is documented in the UI:
grant Zone DNS Edit and Zone Read for the selected zones, configure the backend
environment token, enter the Zone ID and check read access. Follow the
[Cloudflare token documentation](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/).
Game records remain DNS only; see [Cloudflare proxy limitations](https://developers.cloudflare.com/dns/proxy-status/limitations/).
No credentials are collected or returned by this screen.

The Service assignments tab lists current domains with their service, port and
node (when node read access is present). Search, status and node filters are
paginated, with 20 results per page. Released names are hidden by default and can
be selected explicitly. TXT challenges and provider record identifiers are not
part of the global list. Old `/admin/domains` links redirect to the new location,
preserving the selected domain section and node.

**Check DNS access** reads the provider zone; it does not create records or
prove that DNS writes are authorized. No domain becomes Active just from entering
a hostname. Manual DNS must match the expected records. Custom domains also
require their exact `_tyravex.<hostname>` TXT challenge.

## Service UI

The **Network and domains** page provides a connection header and three tabs:
Domains, Ports and Diagnostics. An active primary domain takes display precedence;
otherwise the node connection host and actual allocated port are shown.
Privacy mode masks addresses.

The domain table opens details/actions in a modal. Adding or replacing a domain
uses a modal with an address preview. Owners can choose a hosting prefix, connect
a custom hostname, change its display alias, select a primary address and request
removal. They cannot edit DNS credentials, node endpoints, hosting zones or plan
limits. Service members do not automatically have owner rights.

Incoming ports, a public endpoint and compatible Egg DNS requirements are checked
when adding a domain. Bots can remain outbound-only without a domain or port.
HTTP reverse proxying, certificates and TLS termination are not implemented here.

Replacing a domain reserves the replacement and schedules old DNS cleanup in one
transaction. The type must match, quotas still apply, and a custom replacement
gets a fresh TXT challenge. A collision or worker lease preserves the prior
reservation. Removal releases a hosting name only after owned DNS is cleaned up;
manual records require administrator cleanup. Periodic checks retain TXT proof.

## Egg rules and DNS

Each hosting zone has `allowedEggKeys`. An empty list allows all compatible Eggs;
an explicit list allows those keys across their versions. The backend enforces
the list on direct API calls and automatic assignment, alongside per-service
allowed zones and quotas. Editing rules does not remove existing service domains.

A/AAAA records point to the configured public endpoint. SRV is determined by the
Egg network contract and uses the real allocated host port and protocol.
Minecraft defaults to `_minecraft._tcp`; Valheim uses address plus port.
DNS is not a network proxy. Ordinary Cloudflare HTTP proxying does not forward
arbitrary game TCP/UDP traffic.

Reconciliation claims and port changes serialize on the Service row. Changing a
stopped service's port marks domains for reconciliation; active DNS leases block
the change. Cloudflare cleanup checks exact Tyravex ownership comments before
deleting stored record IDs, including obsolete SRV records. Foreign records are
never adopted or deleted.

## Permissions and billing

Global domain configuration uses `domain:read` / `domain:manage`.
Administrative service operations additionally require service read/manage
permissions. Node endpoints remain governed by node permissions. Network ports
use separate network permissions; view-only access cannot mutate configuration.

The existing per-service policy remains the billing integration point: managed
and custom domain limits, custom-domain allowance and permitted zones. A future
billing plugin should update these entitlements through validated core APIs,
rather than write DNS records or allocate ports itself.

## Migration

`20261127010000_egg_network_domains` adds `DomainZone.allowedEggKeys` with an empty
default and maximum 200 entries, plus four domain/network permissions. Existing
Owner permissions and matching legacy role grants are mapped in SQL. Custom
roles should be reviewed for the desired separation of network and domain access.
The migration does not enable domains, create DNS records or restart services.

Run `pnpm --filter backend test:database:temporary` for migration and allocation
tests on disposable PostgreSQL/Redis. Applying the migration to the panel database
requires a separate operator decision.
