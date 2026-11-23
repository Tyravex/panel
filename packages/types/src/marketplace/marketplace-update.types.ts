export interface MarketplacePluginUpdate {
  pluginId: string;
  installedVersion: string;
  availableVersion: string;
  repositoryId: string;
  repositoryName: string;
  repositoryUrl: string;
  isOfficial: boolean;
  downloadUrl: string;
  sha256: string;
}

export interface MarketplaceUpdatesResponse {
  updates: MarketplacePluginUpdate[];
  checkedAt: string;
  errors: { repositoryId: string; repositoryName: string }[];
}
