import type { MinecraftSoftwareArtifact } from '@shared/types';
import { softwareError } from './software-errors';

/** A hybrid loader switch is a data migration, not an ordinary engine build update. */
export function assertArclightProfileTransition(
  before: MinecraftSoftwareArtifact | undefined,
  after: MinecraftSoftwareArtifact | null,
  keepsData: boolean,
): void {
  if (
    keepsData &&
    after?.engine === 'arclight' &&
    (before?.engine !== 'arclight' || before.loader !== after.loader)
  )
    softwareError('SOFTWARE_MODDED_WORLD_REQUIRES_RESET');
}
