import type { PluginPresentation } from "./plugin-presentation.types";
import type { PluginCompatibility } from "./plugin-compatibility";

/** Functional plugins declare capabilities; the host owns routes and authorization. */
export interface FunctionalPluginManifest {
  schemaVersion: 1;
  compatibility: PluginCompatibility;
  id: string;
  version: string;
  compatibleInstalledVersions?: readonly string[];
  type: "integration";
  runtime: "native";
  name?: string;
  description?: string;
  presentation?: PluginPresentation;
  translations: {
    namespace: `plugin.${string}`;
    defaultLanguage: "en";
    languages: readonly string[];
  };
  database: { schema: string; migrations: readonly string[] };
  permissions: readonly string[];
  roleTemplates?: readonly { name: string; permissions: readonly string[] }[];
}
