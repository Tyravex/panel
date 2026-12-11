import { PLUGIN_API_VERSION, resolvePluginCompatibility, type PluginCompatibility } from "@shared/types";
import { PANEL_BUILD } from "@/shared/config/panel-build";
export const pluginCompatibility = (declaration?: PluginCompatibility) => resolvePluginCompatibility(declaration, { pluginApiVersion: PLUGIN_API_VERSION, panelVersion: PANEL_BUILD.version });
