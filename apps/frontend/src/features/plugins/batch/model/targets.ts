import type {
  MarketplacePlugin,
  MarketplacePluginUpdate,
  NativePluginInventoryEntry,
  PluginRecord,
} from "@shared/types";
import { resolvePluginPresentation } from "@shared/types";
import { getBundledFrontendPlugin } from "../../sdk/registry";
import { pluginCompatibility } from "../../sdk/compatibility";
import { newerNativeVersion } from "../../native/nativePluginVersions";
import type { PluginBatchTarget } from "./types";

const ready = (plugin: { status: string }) =>
  ["INSTALLED", "DISABLED"].includes(plugin.status);
export function nativeBatchTargets(
  entries: NativePluginInventoryEntry[],
  language: string,
  source: string,
  visible: Set<string>,
  allowInstall: boolean,
): PluginBatchTarget[] {
  return entries.flatMap(({ manifest, installed, compatibilityStatus }) => {
    const frontend = getBundledFrontendPlugin(manifest.id);
    if (
      !visible.has(manifest.id) ||
      !frontend ||
      frontend.manifest.version !== manifest.version ||
      compatibilityStatus?.compatible === false ||
      !pluginCompatibility(manifest.compatibility).compatible ||
      (installed &&
        (!ready(installed) ||
          !newerNativeVersion(manifest.version, installed.version))) ||
      (!installed && !allowInstall)
    )
      return [];
    return [
      {
        id: manifest.id,
        version: manifest.version,
        runtime: "native" as const,
        action: installed ? ("update" as const) : ("install" as const),
        installedVersion: installed?.version,
        name: resolvePluginPresentation(
          manifest.id,
          language,
          manifest.presentation,
          manifest,
        ).name,
        source,
      },
    ];
  });
}
export function packageBatchTargets(
  catalog: MarketplacePlugin[],
  installed: PluginRecord[],
  language: string,
  repository: { id: string; name: string; isOfficial: boolean },
): PluginBatchTarget[] {
  return catalog.flatMap((plugin) => {
    const current = installed.find((item) => item.id === plugin.id);
    if (
      !["language", "theme"].includes(plugin.type) ||
      !pluginCompatibility(plugin.compatibility).compatible ||
      (!current && !repository.isOfficial) ||
      (current &&
        (!ready(current) ||
          !["LANGUAGE", "THEME"].includes(current.type) ||
          current.type !== plugin.type.toUpperCase() ||
          !newerNativeVersion(plugin.version, current.version)))
    )
      return [];
    return [
      {
        id: plugin.id,
        version: plugin.version,
        runtime: "package" as const,
        action: current ? ("update" as const) : ("install" as const),
        installedVersion: current?.version,
        name: resolvePluginPresentation(
          plugin.id,
          language,
          plugin.presentation,
          plugin,
        ).name,
        source: repository.name,
        repositoryId: repository.id,
        sha256: plugin.sha256.toLowerCase(),
      },
    ];
  });
}
export function installedPackageTargets(
  installed: PluginRecord[],
  updates: MarketplacePluginUpdate[],
  language: string,
): PluginBatchTarget[] {
  return installed.flatMap((plugin) => {
    if (!ready(plugin) || !["LANGUAGE", "THEME"].includes(plugin.type))
      return [];
    const matches = updates.filter(
      (item) =>
        item.pluginId === plugin.id && item.installedVersion === plugin.version,
    );
    // Never silently choose between several community sources.
    const official = matches.filter((item) => item.isOfficial);
    const candidate =
      official.length === 1
        ? official[0]
        : matches.length === 1
          ? matches[0]
          : undefined;
    if (
      !candidate ||
      !newerNativeVersion(candidate.availableVersion, plugin.version)
    )
      return [];
    return [
      {
        id: plugin.id,
        name: resolvePluginPresentation(
          plugin.id,
          language,
          plugin.presentation,
          plugin,
        ).name,
        version: candidate.availableVersion,
        installedVersion: plugin.version,
        runtime: "package" as const,
        action: "update" as const,
        source: candidate.repositoryName,
        repositoryId: candidate.repositoryId,
        sha256: candidate.sha256.toLowerCase(),
      },
    ];
  });
}
