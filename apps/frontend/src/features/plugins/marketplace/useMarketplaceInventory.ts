import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { nativePluginsApi } from "../native/nativePlugins";
import { pluginsApi } from "../api/pluginsApi";

/** Share one inventory request per login and refresh, regardless of how many cards are rendered. */
export function useMarketplaceInventory(
  runtime: "native" | "package",
  refreshKey = 0,
) {
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const canRead = !!actor?.permissions.includes("plugin:read");
  const native = useQuery({
    queryKey: ["local-plugins", actor?.id, session, refreshKey],
    queryFn: ({ signal }) => nativePluginsApi.catalog({ signal }),
    enabled: canRead && runtime === "native",
    retry: false,
    staleTime: 30_000,
  });
  const packages = useQuery({
    queryKey: ["installed-plugins", actor?.id, session, refreshKey],
    queryFn: ({ signal }) => pluginsApi.list(signal),
    enabled: canRead && runtime === "package",
    retry: false,
    staleTime: 30_000,
  });
  return {
    native,
    packages,
    canRead,
    canManage: canRead && !!actor?.permissions.includes("plugin:manage"),
  };
}
