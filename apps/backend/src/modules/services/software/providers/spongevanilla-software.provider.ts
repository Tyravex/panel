import { spongeVanillaArtifact } from '@shared/types';
import { softwareError } from '../software-errors';

/** SpongeAPI is distinct from Bukkit. New builds need native acceptance before becoming selectable. */
export class SpongeVanillaSoftwareProvider {
  versions(): string[] {
    return [spongeVanillaArtifact().gameVersion!];
  }
  resolve(game: string, requested?: string) {
    const artifact = spongeVanillaArtifact();
    if (
      game !== artifact.gameVersion ||
      (requested && requested !== artifact.version)
    )
      softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    return artifact;
  }
}
