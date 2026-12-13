# Docker Compose installation

Use [First installation and setup](first-run.md) for the deployment installer,
English/Polish browser wizard and domain/HTTPS or local-development modes.

Templates live in `deployment/templates`; image definitions and reverse-proxy
configuration live in `deployment/docker`. Generated configuration belongs
outside the source checkout.

The root `docker-compose.yml` remains development PostgreSQL/Redis infrastructure
only. The installer does not repurpose it or replace its volumes.

The deployment publishes neither database nor backend ports. The frontend binds
to loopback; optional Caddy exposes public HTTPS. The agent and workload containers
remain on their separately configured nodes.

Basic mode selects Caddy automatically from a public HTTPS URL. Advanced mode can
use an existing host proxy through a loopback frontend port; backend/database
ports remain unpublished. The host readiness report is read-only and contains no
secrets. See [first-run modes](first-run.md) and the separate [recovery operator
workflow](restore.md) for restoring an existing encrypted panel backup.

Keep persistent volumes and encryption keys safe. Recreating application
containers must preserve volumes and `.env`; deleting them is not an update.
