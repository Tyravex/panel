/** Pins the catalog entry reviewed by the administrator; URLs are resolved by the server. */
export interface PluginCatalogInstallInput {
  version: string;
  sha256: string;
  /** Batch installs can publish an inactive plugin without briefly enabling it. */
  startDisabled?: boolean;
}
