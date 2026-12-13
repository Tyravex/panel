# Performance validation: 2026-11-22

Implementation and repeatable commands: [performance.md](../performance.md).

## Isolated API/PostgreSQL load results

The test ran on the local Windows host with a disposable PostgreSQL 15 container, production auth/services/notification controllers and real JWT sessions/RBAC checks. The load generator ran in a separate Node process on the same host. Each active account made sequential requests with approximately 2 seconds of think time.

Dataset: 200 accounts, 1000 services, 40000 notifications; real login with bcrypt cost 10. Each stage lasted 30 seconds after warmup.

| Active users | Requests | Requests/s | Client p95 | Client p99 | Errors | Sampled peak connections |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | 160 | 5.33 | 9.88 ms | 14.51 ms | 0 | 4 |
| 50 | 756 | 25.19 | 8.95 ms | 10.47 ms | 0 | 8 |
| 100 | 1509 | 50.29 | 8.57 ms | 10.15 ms | 0 | 8 |
| 200 | 3010 | 100.30 | 8.41 ms | 10.00 ms | 0 | 10 |

All stages passed the proposed p95 < 500 ms and failed-request rate < 1% thresholds. No pool waiters were observed in the 100 ms samples; shorter transient waits are not excluded. At 200 users, backend CPU was approximately 19.16% of one core and peak sampled backend RSS was 262.25 MiB. PostgreSQL and load-generator resource usage are separate from these backend figures.

The request mix covered service lists/details, notifications, paginated notification history and `/auth/me`. Agents, workspace commands, files, backups, games, Support Center, scheduler workers and frontend rendering were excluded. This is a short API/database measurement, not a long-duration stability test or production capacity guarantee. No before-change benchmark was taken, so these numbers do not quantify an improvement over the previous implementation.

Raw report (ignored local artifact): `local-data/performance/performance-2026-11-22T14-21-16.371Z.json`. It includes route results, HTTP status counts, backend CPU/memory, pool peaks and before/after cumulative SQL duration counters. It does not contain credentials or SQL text.

## Functional checks

- Backend build: PASS.
- Frontend build: PASS; existing large-bundle warning remains.
- Full backend unit suite: 278 suites / 2428 tests PASS.
- Full frontend suite: 115 suites / 429 tests PASS, including request cancellation and consecutive-error backoff/recovery.
- Isolated PostgreSQL/Redis suites: 16 suites / 58 tests PASS, including real pool exhaustion/timeout and query-metric privacy tests.
- Scoped ESLint for the new diagnostics, pool configuration, performance harness and changed runtime polling: PASS. This is not a claim that the repository-wide lint baseline is clean.
- After final type/privacy changes, backend build and all 24 affected backend tests passed again; the final full frontend suite and frontend build also passed.
- Load preflight: unauthenticated diagnostics return 401, a user without `settings:read` receives 403, and another user's service returns 404.

Existing migrations were applied only to disposable test databases. The application database, application `.env`, hosted services and agent processes were not changed. Test API processes were closed and owned PostgreSQL/Redis containers were removed. No Git staging, commit or push was performed.
