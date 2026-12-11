import type { PluginPresentation } from "../plugins/plugin-presentation.types";
import type { PluginCompatibility } from "../plugins/plugin-compatibility";

/** Published metadata never selects executable code; native code belongs to the panel build. */
export interface NativeMarketplacePlugin {
  id: string;
  name: string;
  description?: string;
  presentation?: PluginPresentation;
  compatibility?: PluginCompatibility;
  runtime: "native";
  type: "integration";
  repositoryUrl: string;
  path: string;
  languages: string[];
  publishedVersion: string | null;
  compiledVersion: string | null;
}

export interface NativeMarketplaceCatalog {
  status: "AVAILABLE" | "UNAVAILABLE";
  plugins: NativeMarketplacePlugin[];
}
