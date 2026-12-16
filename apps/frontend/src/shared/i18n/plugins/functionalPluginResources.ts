import type { i18n } from "i18next";
import type { FunctionalPluginManifest } from "@shared/types";

/** Native plugins own a namespace and may not replace panel or other plugin resources. */
export function registerFunctionalPluginResources(
  instance: i18n,
  manifest: FunctionalPluginManifest,
  resources: Record<string, Record<string, string>>,
) {
  if (
    !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(manifest.id) ||
    manifest.translations.namespace !== `plugin.${manifest.id}` ||
    !resources.en ||
    !manifest.translations.languages.includes("en")
  )
    throw new Error("Invalid functional plugin translations");
  for (const language of manifest.translations.languages) {
    if (
      !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language) ||
      !resources[language]
    )
      throw new Error("Invalid plugin language");
    for (const [key, value] of Object.entries(resources[language])) {
      if (
        ["__proto__", "constructor", "prototype"].includes(key) ||
        typeof value !== "string" ||
        !value.trim()
      )
        throw new Error("Invalid plugin translation");
    }
  }
  // Validate every language before registering any bundle to avoid a partially applied translation set.
  for (const language of manifest.translations.languages) {
    instance.addResourceBundle(
      language,
      manifest.translations.namespace,
      resources[language],
      false,
      true,
    );
  }
}
