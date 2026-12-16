import type { FunctionalPluginManifest } from "../plugins/functional-plugin.types";
import type { PluginStatus } from "../plugins/plugin-record.types";
import type { PluginCompatibilityResult } from "../plugins/plugin-compatibility";

/** Host inventory is authoritative for installation; registry metadata only describes publication. */
export interface NativePluginInventoryEntry {
  manifest: FunctionalPluginManifest;
  source: "BUNDLED";
  compatibilityStatus?: PluginCompatibilityResult;
  installed: { status: PluginStatus; version: string } | null;
}
