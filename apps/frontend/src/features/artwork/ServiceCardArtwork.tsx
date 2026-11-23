import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import { artworkUrl, type ServiceArtwork } from "./artwork.api";
export function ServiceCardArtwork({ serviceId }: { serviceId: string }) {
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  const query = useQuery({
    queryKey: ["service-artwork", "cards", userId, session],
    queryFn: async ({ signal }) =>
      (
        await api.get<Record<string, ServiceArtwork>>("/artwork/services", {
          signal,
        })
      ).data,
    enabled: !!userId,
    staleTime: 30000,
  });
  const choice = query.data?.[serviceId]?.effective;
  return choice?.bannerAssetId ? (
    <img
      alt=""
      src={artworkUrl(choice.bannerAssetId)}
      className="absolute inset-0 size-full object-cover"
    />
  ) : null;
}
