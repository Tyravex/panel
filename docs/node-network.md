# Node connection addresses and port pools

`modules/node-network` owns connection metadata and node-wide port reservations.
The UI lives in `features/node-network`; shared types live in
`packages/types/src/network`.

## Local testing

Open **Node → Network / Ports → Service connection address**. Enter `localhost`
or `127.0.0.1` when accessing the service from the same machine as the agent.
For another device use the node LAN IP. Do not include a protocol or port.
IPv6 literals are supported and formatted as `[address]:port`.

This address is display/connection metadata only. It does not change the agent
API address, Docker bind configuration, firewall or router forwarding. It is
never passed to the public DNS provider. The separate public DNS section remains
optional and continues rejecting loopback/private IPs and local-only names.

Service owners see their connection address, address scope and allocated ports
under **Addresses and domains**, even when the public domain system is disabled.
Outbound-only bots need no inbound ports.

## Pools and reservations

An enabled pool contains up to 1000 ports (1024–65535) for either TCP or UDP.
Same-protocol pools cannot overlap; TCP and UDP may use the same numeric range.
Existing primary `ServicePortAllocation` records are preserved. Legacy nodes
without pools retain manual Minecraft port allocation. Once TCP pools exist,
new Minecraft allocations must belong to an enabled pool. Existing primary ports
remain valid, including outside subsequently configured ranges or disabled pools.

The node page shows free ports, primary Minecraft allocations and additional
reservations, with service links when the administrator has service read access.
Disabling a pool blocks new reservations and does not stop or deallocate services.
Only empty pools can be removed. Assigned reservations cannot silently move to a
different node; draft node reassignment removes their prior reservations.

Node row locks serialize pool edits and both primary/additional claims. Claim
paths lock Service before Node. Before saving its primary TCP port, the Minecraft
configurator checks reservations and can promote a reservation for the same
service. Competing primary claims also have the existing unique database index.
Port suggestions exclude other services' allocations/reservations, are bounded,
and remain hints: the claim is validated again under lock when saving.

## Runtime support boundary

The current Minecraft installation contract publishes its primary TCP host port
to container TCP 25565. An installed service is not necessarily running; the UI
does not infer an active listener from a reservation or installation status.
Additional TCP/UDP reservations are preparation metadata and are explicitly
shown as **reserved**, not agent-published mappings. Arbitrary container-port
mapping requires a versioned agent contract and the corresponding Egg adapter.
The panel does not claim that creating a pool or reservation opens network access.

## Permissions and migration

Node network reads require `node:read`; connection/pool mutations also require
`node:manage`. Reservation mutations additionally require `service:read:any` and
`service:manage:any`. Owners can only read their own service network addresses.

`20261120030000_node_network` adds the nullable Node connection host and two new
tables. Existing Minecraft allocations are not rewritten. No DNS settings,
credentials, default addresses, ranges or runtime container changes are seeded.
