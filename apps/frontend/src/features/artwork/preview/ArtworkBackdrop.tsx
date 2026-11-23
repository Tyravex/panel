import { artworkUrl } from "../artwork.api";
export function ArtworkBackdrop({ assetId }: { assetId?: string | null }) {
  return assetId ? (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      <img
        src={artworkUrl(assetId)}
        alt=""
        className="size-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-surface/80 to-surface/50" />
    </div>
  ) : null;
}
