import { pluginCompatibility } from "./compatibility";
import { frontendPlugins } from "@/plugins/generated";
import type { FrontendPluginDefinition } from "./frontend-plugin";
export function getFrontendPlugins(): readonly FrontendPluginDefinition[] {
    return frontendPlugins.filter(plugin => pluginCompatibility(plugin.manifest.compatibility).compatible);
}
export function getFrontendPlugin(id: string) {
    return getFrontendPlugins().find(plugin => plugin.manifest.id === id);
}
export const PLUGINS_CHANGED_EVENT = "tyravex:plugins-changed";
export function notifyPluginsChanged() {
    window.dispatchEvent(new Event(PLUGINS_CHANGED_EVENT));
}
export function pluginRoleProtectionHelp(pluginId: string, t: import("i18next").TFunction) {
    return getFrontendPlugin(pluginId)?.roles?.protectionHelp?.(t) ?? t("adminRoles.list.protected");
}
/** Lifecycle controls must still recognize a bundled plugin whose UI is incompatible. */
export const getBundledFrontendPlugin = (id: string) => frontendPlugins.find(plugin => plugin.manifest.id === id);
