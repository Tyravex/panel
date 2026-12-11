import {
  isPluginPresentation,
  type PluginPresentation,
  type PluginPresentationText,
} from "./plugin-presentation.types";

/** Resolve exact locale, its base language and finally English without an i18n dependency. */
export function resolvePluginPresentation(
  id: string,
  language: string,
  presentation?: PluginPresentation,
  fallback?: Partial<PluginPresentationText>,
): PluginPresentationText {
  const metadata = isPluginPresentation(presentation)
    ? presentation
    : undefined;
  if (metadata) {
    const normalized = language.trim().replaceAll("_", "-").toLowerCase();
    const entries = Object.entries(metadata.locales);
    for (const locale of [
      normalized,
      normalized.split("-")[0],
      metadata.defaultLanguage,
    ]) {
      const content = entries.find(
        ([key]) => key.toLowerCase() === locale,
      )?.[1];
      if (content)
        return {
          name: content.name.trim(),
          description: content.description.trim(),
        };
    }
  }
  return {
    name: fallback?.name?.trim() || id,
    description: fallback?.description?.trim() || "",
  };
}
