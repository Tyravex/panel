# Service database workspace

This module owns workload databases. It never uses the panel database or a plugin
schema as a workload database. See the `docs` repository's
`reference/panel/operations/database-workspace.md` for deployment requirements.

- `providers/`: privileged provisioning adapters, separate from tenant data access.
- `browser/`: bounded, read-only queries using a managed database account.
- `backups/`: native client subprocesses and authenticated encrypted archives.
- `operations/`: HTTP admission, access checks, durable requests, schedules,
  quotas and the worker. The facade delegates domain steps to focused files.
- `test/`: unit/HTTP boundaries, disposable panel-database integration and real
  PostgreSQL/MySQL/MariaDB/MongoDB round-trip tests.

The worker claims persisted tasks once and reserves their service. A failed or
interrupted write becomes `UNKNOWN`; it is never automatically repeated. Check
the target database and stop orphaned native clients before explicitly resolving
that reservation. Prefer restoration into a new database. Overwrite requires an
administrative tenant account, exact database-name confirmation and a verified
safety backup. Database operations do not stop applications on external hosts.

Native clients run on the **panel backend host**, not the node agent. Configuring
a database host does not install these tools. Without matching tools the browser
and credential screens remain available, while backup/restore controls explain
the missing prerequisite. No database contents or native stderr enter audit logs.

The backend Docker image includes PostgreSQL clients 15–18, MySQL 8.4,
MariaDB and MongoDB Database Tools. PostgreSQL dump and restore select the
destination server's major version under `SERVICE_DATABASE_POSTGRES_CLIENTS_ROOT`
(`/usr/lib/postgresql` in the image), avoiding incompatible restore commands.
An unavailable major fails the operation; it never falls back to another server.
Panel backups use the same probe with `PANEL_POSTGRES_CLIENTS_ROOT`; explicit
`PANEL_PG_DUMP_PATH` and `PANEL_PG_RESTORE_PATH` overrides retain precedence.
Native deployments can override individual executables using
`SERVICE_DATABASE_PG_DUMP_PATH`, `SERVICE_DATABASE_PG_RESTORE_PATH`,
`SERVICE_DATABASE_MYSQL_PATH`, `SERVICE_DATABASE_MYSQLDUMP_PATH`,
`SERVICE_DATABASE_MARIADB_PATH`, `SERVICE_DATABASE_MARIADB_DUMP_PATH`,
`SERVICE_DATABASE_MONGODUMP_PATH` and `SERVICE_DATABASE_MONGORESTORE_PATH`.

For isolated provider tests, build the Dockerfile's `database-clients` target
and set `TYRAVEX_DATABASE_CLIENT_IMAGE` to that image. The test runner creates
its own database servers and removes them afterwards; existing panel databases
and the persistent database lab are not used.

Database archives are separate from service volume backups. Metadata excludes
credentials; archive encryption depends on the existing persistent service
environment key. Never rotate or discard that key without a recovery plan.
