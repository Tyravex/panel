import i18n from "@/shared/i18n";
import { registerFunctionalPluginResources } from "@/shared/i18n/plugins/functionalPluginResources";
import { registerPluginManagementResources } from "@/features/plugins/i18n/pluginManagement";
import { getFrontendPlugins } from "@/features/plugins/sdk/registry";

/** Compose plugin resources after built-in i18n initialization and before rendering. */
export function initializePluginTranslations() {
  registerPluginManagementResources(i18n);
  for (const plugin of getFrontendPlugins()) {
    registerFunctionalPluginResources(
      i18n,
      plugin.manifest,
      plugin.translations,
    );
  }
}
