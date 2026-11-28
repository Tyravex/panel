# Node and service networking

The backend `modules/node-network` module owns connection metadata, port pools,
group allocation and agent publication evidence. UI components live in
`features/node-network`; shared contracts live in `packages/types/src/network`
and `packages/types/src/eggs/network`.

## Configure a node

Under **Infrastructure → Network → Addresses / Ports**, configure the service connection host and
enabled TCP/UDP pools. **Node → Network / Ports** shows a summary and links to the central editor, filtered to that node.
Use `localhost` or `127.0.0.1` for tests from the agent's
computer, a LAN address for local-network access, or a public address for remote
clients. Enter no scheme, path or port. IPv6 is displayed as `[address]:port`.

The connection host does not change the agent API, Docker bind interface,
firewall or router forwarding. The separate optional public DNS endpoint requires
a public hostname and public IP; local connection metadata is never sent to DNS.

The Infrastructure sidebar contains expandable **Network** and **Regions and
locations** submenus. Clicking their names opens **Addresses** or **Locations**;
the separate arrow only expands or collapses the submenu. Staff without access
to the default page enter the first permitted page instead. The active child
expands its submenu and Infrastructure automatically. Network also links to Ports,
Domains and subdomains, Diagnostics and Overview. `/admin/network` redirects to
the permitted default; the explicit overview is `/admin/network/overview`.

Addresses are grouped in expandable node cards. A node can have up to 100 named
addresses with a client host, optional DNS alias, Docker bind IP and optional
public IPv4/IPv6 DNS targets. The default is used for new allocations; existing
services retain their address. Disabling an address prevents new claims without
stopping its services. An address with pools or allocations cannot be deleted or
have its bind interface changed. DNS aliases do not create an independent port
scope or provision DNS automatically. Addresses, pools, service selection and
node summaries respect RBAC and Privacy mode.

Pools belong to an address. Allocations are unique by node, bind IP, port and
protocol across both allocation tables under a node lock. Distinct concrete IPs
can reuse a port; wildcard listeners conflict with every interface. All ports in
an Egg group use one address. Client addresses behind NAT may differ from bind
IPs; adding a record does not configure the host interface, firewall or NAT.

`20261128010000_node_addresses` backfills configured legacy node endpoints and
links their pools/allocations while retaining wildcard publications and port
numbers. Unconfigured legacy nodes keep nullable address references until they
are configured. Address management lives in `modules/node-network/addresses`
and `features/admin-network/addresses`; contracts remain in `packages/types`.
Address and pool operations reuse the existing node APIs and
forms. Global node/pool lists use fixed pages of 20 items, validated filters and
bounded occupancy queries across both allocation tables. They do not poll agents
for every row. Summaries never expose node credentials or service environment.

## Egg requirements

An Egg can declare `network` with mode `none`, `optional` or `required`,
port slots (`name`, `protocol`, `containerPort`, `hostOffset`, `purpose`)
and DNS mode `none`, `address` or `srv` (with a service name).

Compatibility defaults are resolved without rewriting stored manifests:

- Minecraft: required TCP host port → container 25565; Minecraft SRV.
- Valheim: required consecutive UDP host ports → container 2456 and 2457;
  clients use an address and base port.
- Bots and applications: optional TCP HTTP slot, container 3000 for Node.js
  or 8000 for Python. No incoming allocation is required for outbound-only bots.
- Unsupported game recipes remain blocked until their network is defined.

Game installation and start require a node connection address and complete port
group. A custom domain is optional. The application must listen on the Egg's
container port and a container-accessible interface for optional HTTP ports.
TLS termination and reverse proxying are separate features.

## Allocation and changes

New groups use enabled node pools. The primary slot has offset zero; every
secondary slot must fit an enabled pool of its protocol. TCP and UDP can share a
number. Service then Node row locks serialize allocation, pool edits and claims.
Both primary allocations and additional reservations are checked for collisions.
The entire group is committed or rolled back together.

Complete existing groups are retained even when their pool is later disabled;
foreign collisions are never ignored. Disabling a pool prevents new claims and
does not stop services. Additional manual reservations alone do not publish ports.

Owners configure their service group in **Configuration** or **Network and
domains → Ports**. Draft services can reserve ports before installation. Installed
services require an updated agent and a fresh stopped-process confirmation.
The RPC runs outside the allocation transaction because the workspace broker
takes its own Service lock. A fingerprint of durable jobs and mutations is
compared again under the allocation lock, rejecting activity that completed
between the confirmation and save. Active jobs, mutations, unknown results, schedules and DNS
leases prevent changes. Existing domains prevent disabling incoming traffic.
Port changes queue DNS reconciliation; the next start recreates the owned
container with the new bindings while retaining its volume.

## Publication evidence

A reservation is not evidence of an open port. The agent capability
`service.network.inspect.v1` returns only configured Docker port mappings.
The UI shows Reserved, Confirmed, Mismatch or Unknown. Confirmation does not prove
an external listener, firewall access, NAT forwarding or application health.

Optional bot mappings require `service.network.v1`; their absence blocks dispatch
to older agents. Minecraft and Valheim keep their existing installation payload
format. Updating installed bindings also requires the new agent capability.
Specific bind IPs additionally require `service.network.addresses.v1` for all
recipes. Agents render IPv4/IPv6 Docker publications and report bind agreement
without exposing private interface addresses in service metrics. Domains use the
selected address's public targets and never an unrelated node default.

## Access and migration

Node reads require `node:read` and `network:read`. Node mutations require
`node:manage` and `network:manage`; manual reservations additionally require
service read/manage access. Administrative service network read/write uses the
corresponding service and network permissions. Owner routes check ownership.

`20261127010000_egg_network_domains` adds Egg rules to domain zones and introduces
domain/network permissions. It does not allocate ports, rewrite services or
restart containers. See [service domains](service-domains.md) for DNS setup.

## Individual ports

The port form supports a single port or a range. Single ports use a pool with
identical start and end values. A sparse `NodePortExclusion` record disables a
port or removes it from the pool's available inventory without splitting ranges.
Removed ports can be shown and restored in the pool's port list.

Disabling affects new allocations only. Existing assignments remain valid;
removing an occupied port is rejected. Manual reservations, Minecraft suggestions
and atomic Egg port-group allocation all respect exclusions. Port-state writers
take the same Node lock as allocation writers, preventing a concurrent claim from
bypassing a removal. Different concrete bind addresses retain independent pools.

`20261128020000_node_port_exclusions` adds only the exclusion table, its foreign
key and validation constraints. It does not rewrite pools, assignments or services.

## Node administration

The node Services tab uses `GET /nodes/:id/services`, guarded by both `node:read`
and `service:read:any`. Results are scoped to the node, paginated in batches of 20,
and contain no credentials or environment configuration. Search is debounced in
the client; installation status is explicitly separate from process health.
The Agent tab reads the existing capability endpoint and links to assigned
services. Tabs have URL state and guard unsaved node settings before navigation.
