import {
  panelUpdateVersion,
  type EggRepositoryPreview,
  type PanelBuild,
} from '@shared/types';
import { PANEL_BUILD } from '@/modules/panel-updates/panel-build';
import { comparePanelVersions } from '@/modules/panel-updates/release-selection';

/** Registry metadata must not change the digest of an already imported Egg. */
export function readEggMinimumPanelVersion(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const parsed = panelUpdateVersion(value);
  if (!parsed || parsed !== value)
    throw new Error('Invalid minimum panel version');
  return parsed;
}

export function applyEggPanelRequirement(
  entry: EggRepositoryPreview['entries'][number],
  build: PanelBuild = PANEL_BUILD,
): void {
  if (!entry.minPanelVersion || entry.state === 'INVALID') return;
  // Source checkouts have no release identity; installer capabilities still apply.
  if (build.channel === 'development' && build.version === 'development') {
    entry.panelCompatibility = 'DEVELOPMENT';
    return;
  }
  const comparison = comparePanelVersions(build.version, entry.minPanelVersion);
  entry.panelCompatibility =
    comparison !== null && comparison >= 0 ? 'COMPATIBLE' : 'UPDATE_REQUIRED';
  if (entry.panelCompatibility === 'UPDATE_REQUIRED') {
    entry.state = 'UNSUPPORTED';
    entry.error = 'EGG_PANEL_VERSION_REQUIRED';
  }
}
