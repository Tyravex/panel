import { ARCLIGHT_PROFILE_OPTIONS, arclightArtifact } from '@shared/types';
import { softwareError } from '../software-errors';

/** Loader builds are compiled and checksum-pinned after native acceptance, never selected from nightlies. */
export class ArclightSoftwareProvider {
  versions(): string[] {
    return ['1.21.1'];
  }
  resolve(game: string, requested?: string) {
    if (game !== '1.21.1') softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    const profile =
      requested === undefined
        ? ARCLIGHT_PROFILE_OPTIONS[0]
        : ARCLIGHT_PROFILE_OPTIONS.find(
            (row) => row.engineVersion === requested,
          );
    if (!profile) softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    const artifact = arclightArtifact(profile.id);
    if (!artifact) softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    return artifact;
  }
}
