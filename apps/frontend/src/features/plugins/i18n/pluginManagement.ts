import type { i18n } from "i18next";
import { useTranslation } from "react-i18next";
import en from "./en.json";
import pl from "./pl.json";
import de from "./de.json";

const namespace = "plugin-management";
const resources = { en, pl, de };

export function registerPluginManagementResources(instance: i18n) {
  for (const [language, resource] of Object.entries(resources))
    instance.addResourceBundle(language, namespace, resource, true, false);
}

export function usePluginManagementTranslation() {
  const { t, i18n: instance } = useTranslation(namespace);
  const language = (
    instance?.resolvedLanguage ??
    instance?.language ??
    "en"
  ).split("-")[0];
  const resource = resources[language as keyof typeof resources] ?? en;
  return {
    t: (key: keyof typeof en) => t(key, { defaultValue: resource[key] }),
  };
}
