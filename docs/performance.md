# Performance diagnostics and isolated load tests

## Implemented scope

- `PrismaModule` owns the shared application `PrismaService`. Users and audit modules import it instead of registering additional clients.
- PostgreSQL pool size, connection wait and idle connection lifetime have validated, explicit limits.
- Query duration histograms retain counts, total/max duration and slow-query counts. SQL text and parameters are neither retained nor logged by this instrumentation.
- HTTP middleware measures completed and aborted requests, including authentication failures. It assigns a server-generated `X-Request-Id` and logs slow requests using route templates, status and duration. Workspace command diagnostics additionally include the validated operation, service ID and measured database/agent/Docker stages. Query strings, request bodies, headers, file paths, log contents and secrets are excluded.
- Metrics use fixed histogram buckets and at most 128 distinct route templates plus an overflow bucket. Memory consumption does not grow with request history.
- Service runtime polling uses approximately 10 seconds for a running service and 20 seconds for a stopped service, with a stable ±10% offset. Consecutive failures back off to approximately 15/30/60 seconds. HTTP 401/403/404 stops periodic polling; focus, explicit refresh and lifecycle query invalidations can still trigger a request. Successful requests reset the backoff. Background polling stays disabled and obsolete requests are aborted.
- Resource reads use shared, timestamped Agent samples. Console logs poll separately every 5 seconds only in the console view. Readiness polls every 30 seconds (60 seconds after an error), never in the background. See [runtime observability](service-runtime-observability.md) for capability negotiation, cache scope and local measurements.

## Configuration

Only `.env.example` is updated. Existing local `.env` files are not modified.

| Variable | Default | Accepted range | Meaning |
| --- | --- | --- | --- |
| `DATABASE_POOL_MAX` | 10 | 1–100 | Maximum shared Prisma connections per backend process |
| `DATABASE_POOL_CONNECTION_TIMEOUT_MS` | 5000 | 100–60000 | Maximum wait for a connection; does not cancel an executing SQL statement |
| `DATABASE_POOL_IDLE_TIMEOUT_MS` | 30000 | 1000–600000 | Idle connection lifetime |
| `DATABASE_SLOW_QUERY_MS` | 250 | 1–60000 | Slow-query counter threshold |
| `PERFORMANCE_SLOW_HTTP_MS` | 1000 | 1–600000 | Structured slow HTTP log threshold |

Connection budgets must include every backend instance, database maintenance and any separate plugin migration connections. Increasing the pool without measurement is not a capacity fix.

## Protected diagnostics

`GET /admin/performance` requires a valid session and `settings:read`. Responses use `Cache-Control: no-store` and contain:

- HTTP counters/histograms per route template and current active request count;
- current pool total/idle/waiting counts and configured limits;
- cumulative query durations and slow-query count;
- backend process RSS/heap/external memory, CPU microseconds and uptime.

All metrics are process-local and cumulative since startup. They are not a cluster-wide or persistent monitoring system. Histogram percentiles are bucket upper bounds; `null` means no sample or a percentile above the final 60-second bucket. Pool waiting is an instantaneous queue length, not a wait-duration histogram. Query duration includes driver/client timing and is not pure PostgreSQL execution time.

The protected endpoint is operational diagnostics; this step does not add a new page or change the admin overview.

## Isolated tests

Run after explicit approval for a temporary database and local test server:

```powershell
pnpm --filter backend run test:performance:temporary
```

The runner compiles before starting infrastructure, creates a uniquely labelled disposable PostgreSQL container on an allocated loopback port, and applies existing migrations only to `tyravex_integration`. It never invokes the application seed. The allocated port is explicitly passed to the database guard. The label is checked before deleting its own container and temporary data; existing containers are not stopped.

The harness uses production auth/services/notification controllers, JWT strategy, session and permission guards, shared Prisma service and real PostgreSQL queries. It excludes agent, scheduler, installation and plugin workers. Registration is unavailable because no Redis is configured, and no registration requests are sent.

Fixtures contain 200 users with a real bcrypt hash (cost 10), a shared role with one membership per account, 1000 services and 40000 notifications. Each user authenticates through the real login endpoint. Tokens travel to the separate load-client process through stdin; they are not written to reports or command arguments. Preflight checks reject unauthenticated diagnostics, diagnostics without permission and another user's service.

After a 5-second warmup, stages run with 10/50/100/200 active accounts, 30 seconds each and approximately 2 seconds of think time. The request mix rotates service lists, service details, recent notifications, notification history and `/auth/me`. Each account issues requests sequentially; latency reduces achieved throughput rather than creating an unbounded backlog. Redirects are rejected, HTTP requests time out after 10 seconds, stage samples are capped, and only an explicit `127.0.0.1` HTTP port is accepted.

Optional controls:

```powershell
$env:PERFORMANCE_STAGE_SECONDS = '60' # 5–120 seconds
$env:PERFORMANCE_THINK_MS = '2000'    # 100–30000 milliseconds
```

Reports are saved under ignored `local-data/performance/`. They contain exact client latency percentiles including body transfer/parsing, HTTP statuses/errors, throughput, per-route results, pool peaks sampled every 100 ms, backend memory/CPU and before/after cumulative diagnostics. Proposed acceptance criteria are p95 below 500 ms and fewer than 1% failed requests in every stage. A failed threshold gives a nonzero exit code while preserving the report and cleaning up infrastructure.

The load client is a separate Node process. API, PostgreSQL and load generation still share the host. Results describe this dataset and request mix, not a production capacity guarantee. They do not cover workspace/agent telemetry, file transfer, backup execution, Support Center, large installations, frontend rendering or long-running memory growth. A longer soak test and a separate load-generator host are later steps.

## Follow-up work driven by measurements

1. Identify expensive routes and SQL plans; use `pg_stat_statements` separately when database configuration changes are approved.
2. Add bounded recent-notification retrieval with an accurate unread summary and preserve history pagination; do not silently truncate unread counts.
3. Evaluate indexes using measured plans and realistic history sizes. No new production indexes or migrations are introduced here.
4. Extend authenticated push telemetry while retaining ownership, live session and support-consent checks.
5. Design per-node/per-user limits for expensive operations. Existing worker concurrency and operation locks remain unchanged in this step.
6. Agree on retention for notifications and operation history. No historical or audit data is deleted automatically.
