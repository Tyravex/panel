import { Image } from "lucide-react";
import { artworkUrl } from "./artwork.api";
export function ArtworkPreview({
  name,
  bannerAssetId,
  iconAssetId,
  bannerUrl,
  iconUrl,
}: {
  name: string;
  bannerAssetId?: string | null;
  iconAssetId?: string | null;
  bannerUrl?: string;
  iconUrl?: string;
}) {
  const banner =
    bannerUrl || (bannerAssetId ? artworkUrl(bannerAssetId) : undefined);
  const icon = iconUrl || (iconAssetId ? artworkUrl(iconAssetId) : undefined);
  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-r from-primary/25 to-surface">
      <div className="h-28">
        {banner && (
          <img src={banner} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="relative flex items-center gap-3 border-t border-border-subtle bg-surface p-4">
        <div className="-mt-9 flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-surface bg-surface-elevated">
          {icon ? (
            <img src={icon} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <Image size={22} className="text-primary" />
          )}
        </div>
        <p className="min-w-0 truncate font-semibold">{name}</p>
      </div>
    </div>
  );
}
