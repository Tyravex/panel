import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import type { ArtworkLibrary } from "@shared/types";
export function useArtworkLibrary() {
  const user = useAuthStore((state) => state.user);
  return useQuery({
    queryKey: ["admin-artwork", user?.id],
    queryFn: async ({ signal }) =>
      (await api.get<ArtworkLibrary>("/admin/artwork", { signal })).data,
  });
}
