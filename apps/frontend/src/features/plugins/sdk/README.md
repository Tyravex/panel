# Frontend plugin extension points

`frontend-plugin.ts` defines the host contract. `registry.ts` exposes only compatible entries from reviewed generated composition. Plugin-owned components and translations remain in their canonical plugin repository and the synchronized `src/plugins/<key>` mirror.

`PluginDiscoveryCards` renders only optional `DiscoveryCard` components declared by a plugin. It does not contain plugin identifiers, translations, database installation calls or automatic activation. Discovery components may link to interactive previews before installation; actual installation uses the shared native lifecycle API and requires explicit confirmation. Each component is isolated by `PluginBoundary`.

Do not edit source mirrors directly. Change the canonical package, review its inventory, synchronize it and regenerate composition with `scripts/plugins/composition.cjs`.
