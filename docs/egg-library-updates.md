# Egg library and updates

The library offers **Add from catalog**, repository selection, search, individual import and bulk selection. Imported definitions remain pending review and disabled. Import results link directly to the definition's approval and availability controls.

An Egg with a known newer version exposes **Update**. This view filters the source catalog to newer versions of the same Egg key, shows the version transition and imports immutable definitions without replacing existing manifests. Already imported versions link to their management page.

Official repository previews also read `registry.v2.json` at the same pinned Git commit. Declarative v2 definitions are visible as unsupported while their execution integration is unfinished. They cannot be imported through synchronization. An unavailable optional v2 index produces a warning while preserving the v1 catalog.

## Applying an approved official definition

The availability card offers **Apply to compatible services** for enabled, approved official Eggs. This action requires both `egg:manage` and `service:manage:any`; the server enforces both permissions.

Only drafts using an older version of the same Egg key from the same canonical official repository are eligible. The operation locks services in stable order before locking the repository, rechecks assignments and approval, and rejects downgrades. It preserves installed or failed services, active jobs, agent command history, schedule reservations and unresolved workspace operations. Changed workload types, application sources, unavailable profiles and missing required environment values require review.

Successful changes update the Egg assignment and resolved runtime image, preserving resource limits, files, encrypted variables and source configuration. Each change is written to the administrative audit log. The result identifies skipped services and their reasons. No container is restarted or reinstalled.

Automatic catalog synchronization retains its existing scope: it downloads pending definitions. It does not implicitly approve them, reassign services or update running containers.

The implementation is split between backend `modules/eggs/catalog`, frontend `features/eggs/catalog`, shared result/preview contracts in `packages/types`, and module-local test directories.
