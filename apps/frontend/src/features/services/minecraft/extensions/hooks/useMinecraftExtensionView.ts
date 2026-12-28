import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { minecraftExtensionsApi } from "../api/minecraftExtensionsApi";

export function useMinecraftExtensionView(
  id: string,
  enabled: boolean,
  admin = false,
) {
  const user = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const allowed = enabled && user !== undefined;
  return useQuery({
    queryKey: ["minecraft-extensions", id, admin, user, session, allowed],
    queryFn: ({ signal }) => minecraftExtensionsApi(id, admin).view(signal),
    enabled: allowed,
    retry: false,
    staleTime: 5000,
  });
}
