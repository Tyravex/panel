# Egg Marketplace

The administrative Marketplace is available at `/admin/eggs/marketplace` to accounts with `egg:read` and `egg-repository:sync`. It loads an enabled repository's catalog and local definitions independently of browser storage.

Each repository shows one card per Egg identity, selecting the highest published version. **Added to panel** means at least one local definition exists for this identity in the selected repository; it does not mean that a service is installed. Cards show the highest local version, approval/availability and the total number of assigned services across local versions. Filters distinguish added, missing and updateable identities.

An already imported version is never offered for import again, even when it is pending approval or the remote preview still says `NEW`. A newer local version prevents a downgrade. Unavailable, conflicting and unsupported catalog entries cannot be imported.

**Add and make available** is an explicit action visible only with `egg:import`, `egg:approve` and `egg:manage`. The existing server endpoints enforce each permission and audit the import, approval and enablement steps. If publication fails after import, the definition is retained and reloaded from the panel; the administrator can finish setup in its details. These steps are not represented as a single atomic transaction.

Available updates open a modal in the Marketplace. Closing it refreshes local state. Repository selection scopes all status calculations; matching keys in another repository do not mark an entry as added.

The library also groups versions by repository and identity before pagination. It shows the highest local version and aggregate service count, retaining all definitions and service bindings. Historical versions remain accessible through Egg details. Family filters match definitions within a family, while private tag visibility is enforced before merging family metadata.

The Minecraft v2 entry remains visibly unsupported until its panel/agent execution integration is complete. This Marketplace change does not bypass that compatibility gate, install a service, or migrate a running workload.
