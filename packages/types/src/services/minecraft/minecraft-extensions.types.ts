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
}
export interface MinecraftExtensionAgentPlan {
  engine: string;
  gameVersion: string;
  files: MinecraftExtensionFile[];
  remove: string[];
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
  history: { at: string; projectIds: string[]; filenames: string[] }[];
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
}
