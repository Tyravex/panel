export interface PluginUpdatePreview {
  id: string;
  installedVersion: string;
  availableVersion: string;
  expectedUpdatedAt: string;
  sha256: string;
}

export interface PluginCatalogUpdatePreview extends PluginUpdatePreview {
  repositoryId: string;
  repositoryName: string;
  repositoryUrl: string;
  isOfficial: boolean;
  downloadUrl: string;
}

export interface PluginCatalogUpdateInput {
  repositoryId: string;
  availableVersion: string;
  sha256: string;
  expectedUpdatedAt: string;
}
