import type { PluginPresentation } from "./plugin-presentation.types";

export type PluginType =
  "LANGUAGE" | "THEME" | "INTEGRATION" | "BILLING" | "NOTIFICATION" | "OTHER";

export type PluginStatus =
  | "INSTALLED"
  | "DISABLED"
  | "INSTALLING"
  | "UPDATING"
  | "UNINSTALLING"
  | "FAILED";

/** HTTP consumers use string timestamps; backend projections may explicitly select Date before serialization. */
export interface PluginRecord<TTimestamp = string> {
  name?: string;
  description?: string;
  presentation?: PluginPresentation;
  id: string;
  type: PluginType;
  version: string;
  status: PluginStatus;
  sourceRepository: string | null;
  installedAt: TTimestamp;
  updatedAt: TTimestamp;
}

export type PluginInstallResult = InstalledPluginResult;

export type PluginUninstallResult = UninstalledPluginResult;

export interface InstalledPluginResult {
  id: string;
  type: "LANGUAGE" | "THEME";
  version: string;
  status: "INSTALLED" | "DISABLED";
  presentation?: PluginPresentation;
}

export interface UninstalledPluginResult {
  id: string;
  removed: true;
  cleanupPending: boolean;
}

export interface PluginPackageUpdateResult {
  id: string;
  version: string;
  previousVersion: string;
  status: PluginStatus;
}
