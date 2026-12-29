import type { EggArtwork } from '@shared/types';
import { validateEggArtwork } from './egg-artwork-manifest';

/** Gallery entries remain Artwork choices, never application/software profiles. */
export function eggArtworkEntries(name: string, artwork: EggArtwork) {
  validateEggArtwork(artwork);
  const entries: {
    iconId?: string;
    bannerId?: string;
    name: string;
    artwork: EggArtwork;
    isDefault: boolean;
    sortOrder: number;
  }[] = [];
  if (artwork.banner || artwork.icon) {
    entries.push({
      name,
      artwork: { banner: artwork.banner, icon: artwork.icon },
      isDefault: true,
      sortOrder: 0,
    });
  }
  for (const banner of artwork.banners ?? []) {
    // The primary banner already has a stable default choice; variants remain independent.
    if (artwork.banner?.sha256 === banner.image.sha256) continue;
    entries.push({
      bannerId: banner.id,
      name: banner.name,
      artwork: { banner: banner.image },
      isDefault: entries.length === 0,
      sortOrder: entries.length,
    });
  }
  for (const icon of artwork.icons ?? []) {
    // A default icon is already available through the main Egg choice.
    if (artwork.icon?.sha256 === icon.image.sha256) continue;
    entries.push({
      iconId: icon.id,
      name: icon.name,
      artwork: { icon: icon.image },
      isDefault: entries.length === 0,
      sortOrder: entries.length,
    });
  }
  return entries;
}
