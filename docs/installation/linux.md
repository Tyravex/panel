# Linux installation

The first-run installer supports a fresh Docker Compose deployment with
PostgreSQL, Redis and an HTTPS reverse proxy. It can also use dedicated external
PostgreSQL and Redis. Read [First installation and setup](first-run.md) for
prerequisites, the read-only plan, explicit apply, secrets and the browser wizard.

Docker installation, firewall rules and the node agent are configured separately.
Never expose the Docker socket or the agent's local diagnostics publicly.

Production readiness still requires validation on the target Linux host, DNS,
HTTPS, backups and the release acceptance criteria. Local Docker Desktop tests
alone do not certify every production environment.

Updates use the [release update procedure](../operations/panel-updates.md),
not the first-install command against an existing directory or database.
