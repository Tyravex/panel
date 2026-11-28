# Service runtime reads and native Minecraft libraries

## Runtime contract

Agents advertise `service.runtime.reads.v2` when their workspace helper is available.
The panel negotiates each read and falls back to the existing `runtime.status`
operation for older agents:

| Operation | Work performed |
| --- | --- |
| `runtime.metrics` | Ownership/state checks, last resource sample, stored disk usage and port inspection; no helper, logs or synchronous resource collection |
| `runtime.logs` | Ownership/state checks and at most 200 log lines / 64 KiB |
| `runtime.preflight` | Ownership/state checks; a running process already passed start checks; a stopped process uses the existing helper |
| `runtime.network` | Ownership/state checks and published port inspection, independent of resource collection |
| `runtime.status` | Compatible combined response for older clients and existing support workflows |

Every actual configured start still performs startup preflight, ownership and disk
checks. The running-process readiness shortcut cannot authorize or bypass a start.

## Sampling and caches

One Agent sampler runs every five seconds. It lists containers belonging to the
configured node, intersects them with known installed services, and obtains stats
in batches of at most 64. Samples expire after 15 seconds. Missing/expired values
remain unavailable; a confirmed stopped process reports zero CPU/memory.
Lifecycle/container replacement and filesystem mutations invalidate samples;
generation checks prevent an older in-flight sample from undoing invalidation.
Disk monitoring and its stop-on-limit policy remain independent.

The backend coalesces matching reads and caches results for five seconds (logs:
two seconds), counted after completion. Its bounded cache includes actor, service,
node session, administrative scope, operation, and service/configuration revisions.
Ownership and current node-session checks run before every cache lookup. Writes
invalidate the service cache both before dispatch and after completion. These
caches neither replace authentication nor cache support-access authorization.

The browser separates resource and console queries, includes the authenticated
account/session in their keys, stops background polling and backs off failures.
Console reads are enabled only in the overview. Resource freshness follows the
sample timestamp rather than the time the HTTP response arrived.

## Diagnostics

Slow workspace HTTP logs contain measured `databaseMs`, `agentRoundTripMs`,
`agentExecutionMs`, and `dockerMs`, plus operation/service identity. A cache hit is
marked separately and does not reuse a prior request's Docker timing. No request
arguments, file contents, console text, environment or credentials enter this log.
Agent execution and Docker durations overlap; they must not be added together.

## Local verification on 2026-11-28

A nine-request read-only sample against the running Minecraft Test service on
Windows Docker Desktop produced:

| Agent operation | Median | p95 (maximum of nine samples) |
| --- | ---: | ---: |
| Combined `runtime.status` | 581 ms | 656 ms |
| Resources `runtime.metrics` | 158 ms | 166 ms |
| Running `runtime.preflight` | 102 ms | 230 ms |
| Console `runtime.logs` | 155 ms | 162 ms |
| Ports `runtime.network` | 155 ms | 167 ms |

These are direct Agent execution measurements with Docker warm, not end-to-end
HTTP timings or a multi-user load test. Earlier supplied HTTP logs had readiness
median/p95 1635/1767 ms and workspace median/p95 1611/1742 ms. Those older HTTP
samples include different stages and must not be used to claim an equivalent
percentage improvement from the Agent-only sample.

The opt-in disposable Minecraft proof reached `Done` twice, confirmed native JNA
mapping from the dedicated executable tmpfs, and preserved its test world. The
approved live restart used the normal configured-start implementation and retained
the existing data volume. Minecraft Test reached `Done` in 12.3 seconds; its world
directory had the same filesystem identity before and after replacement, and JNA
mapping was confirmed. The updated Agent reconnected to the panel.
No database migration is required by these changes.
