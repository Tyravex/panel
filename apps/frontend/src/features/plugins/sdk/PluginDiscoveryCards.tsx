import { Suspense } from "react";
import { getFrontendPlugins } from "./registry";
import { PluginBoundary } from "./PluginBoundary";
export function PluginDiscoveryCards() {
  return (
    <>
      {getFrontendPlugins().map(({ manifest, DiscoveryCard }) =>
        DiscoveryCard ? (
          <PluginBoundary key={manifest.id}>
            <Suspense fallback={null}>
              <DiscoveryCard />
            </Suspense>
          </PluginBoundary>
        ) : null,
      )}
    </>
  );
}
