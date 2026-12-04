import { artworkUrl } from "./artwork.api";
import { useServiceCardsArtwork } from "./hooks/useServiceCardsArtwork";
export function ServiceCardArtwork({ serviceId }: { serviceId: string }) {
  const query = useServiceCardsArtwork();
  const choice = query.data?.[serviceId]?.effective;
  return choice?.bannerAssetId ? (
    <img
      alt=""
      src={artworkUrl(choice.bannerAssetId)}
      className="absolute inset-0 size-full object-cover"
    />
  ) : null;
}
