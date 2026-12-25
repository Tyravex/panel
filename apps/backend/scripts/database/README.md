# Database scripts

## Persistent local workload hosts

Run from the panel repository root:

```text
node apps/backend/scripts/database/lab.cjs up
node apps/backend/scripts/database/lab.cjs status
node apps/backend/scripts/database/lab.cjs credentials
node apps/backend/scripts/database/lab.cjs verify-network
node apps/backend/scripts/database/lab.cjs stop
```

`up` starts only the `tyravex-database-lab` Compose project and registers its four
hosts in the explicitly guarded local development panel database. The helper
requires the current backend build and an active Owner for host audit entries.
It tests logins before registering hosts, pins the local MySQL server public key
and reuses saved passwords. Re-running it does not recreate persistent data.

| Engine | Host port | Administrative account |
| --- | --- | --- |
| PostgreSQL 17 | 15432 | tyravex_admin |
| MySQL 8.4 | 13306 | root |
| MariaDB 11.4 | 13307 | root |
| MongoDB 8 | 17017 | tyravex_admin (authentication database: admin) |

Ports bind only to `127.0.0.1`. On Docker Desktop, applications inside containers
use `host.docker.internal` and the same host port. `verify-network` checks this
route using a temporary PostgreSQL client container; it does not alter a service.
The host stored for the local backend is `127.0.0.1`; replace that hostname when
using generated connection examples inside a service container.

Credentials are generated once in ignored `local-data/database-lab/hosts.env`.
The Windows directory uses the current user's SID and SYSTEM access; Unix mode
flags restrict the directory and file. Do not commit credentials or delete this
file while retaining the volumes. The helper refuses to generate replacement
passwords when Compose volumes already exist. Administrative credentials are for
the panel host configuration; applications should use panel-created tenant users.

`stop` retains all volumes and host records. The Compose restart policy starts
the lab again when Docker restarts unless the containers were explicitly stopped.
No command here updates the panel Docker deployment or existing service
containers. No cleanup command implicitly deletes database volumes.

Native backup tools still have to be installed on the backend host. A database
server container does not install `pg_dump`, MySQL clients or MongoDB Database
Tools into the Windows backend process. See the database workspace guide in the
`docs` repository for tool paths and archive requirements.

## Read-only client prerequisite check

From the repository root, run `pnpm --filter backend database:clients:check`.
It loads the backend's `.env`, probes export/restore executables and checks the
panel's PostgreSQL client selection. It never writes to a database or prints
credentials. Exit code 1 means at least one engine's tools are unavailable;
install only the engines your deployment actually uses.

On a native Windows/Linux backend, install official PostgreSQL clients, MySQL
clients, MariaDB clients and MongoDB Database Tools as needed. Configure absolute
`SERVICE_DATABASE_*_PATH` values printed by the check, or put those executables
on the backend process's PATH. PostgreSQL dump and restore versions must match
the target server major version. `SERVICE_DATABASE_POSTGRES_CLIENTS_ROOT` and
`PANEL_POSTGRES_CLIENTS_ROOT` can select `<root>/<major>/bin/<tool>` automatically;
explicit executable paths take precedence. Restart the backend after changing
its environment. Installing tools inside a database container does not install
them on the native backend host.

The shipped backend Docker image includes clients for all four engines and
PostgreSQL 15–18. Rebuilding the image is required to obtain these clients in an
older deployment. A running service/database container need not be recreated.

## Disposable provider validation

`run-service-database-providers.cjs` creates separate labelled temporary test
containers and removes only its owned test resources. It never uses the
persistent lab or the panel's configured workload hosts.
