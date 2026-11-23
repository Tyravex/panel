export interface PluginManagedRole {
  pluginId: string;
  pluginStatus: "INSTALLED" | "DISABLED";
  protected: true;
}
export interface PluginRoleCandidate {
  id: string;
  name: string;
  managed: boolean;
  permissions?: string[];
}
