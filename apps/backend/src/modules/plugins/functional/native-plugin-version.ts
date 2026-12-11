import type { FunctionalPluginManifest } from '@shared/types';
import { newerPluginVersion } from '../updates/plugin-update-version';

const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** Compatibility is declared by reviewed plugin sources, never by a remote catalog. */
export function acceptedNativePluginVersions(
  manifest: Pick<
    FunctionalPluginManifest,
    'version' | 'compatibleInstalledVersions'
  >,
): string[] {
  if (!versionPattern.test(manifest.version)) return [];
  return [
    ...new Set([
      manifest.version,
      ...(manifest.compatibleInstalledVersions ?? []).filter(
        (version) =>
          versionPattern.test(version) &&
          !newerPluginVersion(version, manifest.version),
      ),
    ]),
  ];
}

export function supportsNativePluginVersion(
  manifest: Pick<
    FunctionalPluginManifest,
    'version' | 'compatibleInstalledVersions'
  >,
  version: string,
): boolean {
  return acceptedNativePluginVersions(manifest).includes(version);
}
