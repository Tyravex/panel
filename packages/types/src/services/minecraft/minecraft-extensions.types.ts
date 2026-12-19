export interface MinecraftExtensionFile {
  projectId: string;
  versionId: string;
  filename: string;
  url: string;
  sha512: string;
  size: number;
  kind: "plugin" | "mod" | "config";
  destination?: string;
  contentBase64?: string;
  enabled?: boolean;
}
export interface MinecraftExtensionAgentPlan {
  engine: string;
  gameVersion: string;
  files: MinecraftExtensionFile[];
  remove: string[];
  /** Local management is opt-in and requires the v2 agent capability. */
  action?: "INSTALL" | "REMOVE" | "ENABLE" | "DISABLE";
  target?: string;
  pack?: {
    projectId: string;
    versionId: string;
    sha512: string;
    loaderVersion: string;
  };
}
export interface MinecraftInstalledExtension extends MinecraftExtensionFile {
  installedAt: string;
}
export interface MinecraftExtensionsView {
  revision: string;
  installed: MinecraftInstalledExtension[];
  history: {
    at: string;
    projectIds: string[];
    filenames: string[];
    action?: "INSTALL" | "REMOVE" | "ENABLE" | "DISABLE";
  }[];
  localFiles?: MinecraftLocalExtension[];
  detectedEngine?: string;
  detection?: "DETECTED" | "UNKNOWN";
  running?: boolean;
}
export interface MinecraftLocalExtension {
  path: string;
  filename: string;
  kind: "plugin" | "mod";
  size: number;
  enabled: boolean;
  managed: boolean;
  projectId?: string;
  versionId?: string;
}
export interface MinecraftExtensionManagerView extends MinecraftExtensionsView {
  engine: string;
  configuredEngine: string;
  gameVersion: string;
  canManage: boolean;
  managementReady: boolean;
  compatible: boolean;
}
export interface MinecraftExtensionPlan extends MinecraftExtensionAgentPlan {
  id: string;
  expiresAt: string;
  revision: string;
  backupRequired: true;
  bytes: number;
}
export interface MinecraftExtensionSearchHit {
  projectId: string;
  title: string;
  description: string;
  kind: "plugin" | "mod" | "modpack";
  author?: string;
  iconUrl?: string | null;
  downloads?: number;
}
export type MinecraftExtensionKind = MinecraftExtensionSearchHit["kind"];
export type MinecraftExtensionSort =
  "relevance" | "downloads" | "newest" | "updated";
export interface MinecraftExtensionCatalog {
  hits: MinecraftExtensionSearchHit[];
  offset: number;
  limit: number;
  total: number;
}
export interface MinecraftExtensionVersion {
  id: string;
  name: string;
  version: string;
  channel: "release" | "beta" | "alpha";
  publishedAt: string;
  gameVersions: string[];
  loaders: string[];
}
