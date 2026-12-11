export interface PluginPresentationText {
  name: string;
  description: string;
}

/** Display text does not grant capabilities or establish plugin provenance. */
export interface PluginPresentation {
  defaultLanguage: "en";
  locales: Record<string, PluginPresentationText>;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const isPluginDisplayText = (
  value: unknown,
  limit: number,
  allowEmpty = false,
): value is string =>
  typeof value === "string" &&
  (allowEmpty || value.trim().length > 0) &&
  value.length <= limit &&
  !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);

/** Bounded plain-text metadata shared by package, registry and client validation. */
export function isPluginPresentation(
  value: unknown,
): value is PluginPresentation {
  if (
    !record(value) ||
    value.defaultLanguage !== "en" ||
    !record(value.locales) ||
    Object.keys(value).some(
      (key) => key !== "defaultLanguage" && key !== "locales",
    )
  )
    return false;
  const entries = Object.entries(value.locales);
  if (
    entries.length < 1 ||
    entries.length > 20 ||
    !Object.prototype.hasOwnProperty.call(value.locales, "en")
  )
    return false;
  const languages = new Set<string>();
  return entries.every(([language, content]) => {
    const normalized = language.toLowerCase();
    if (
      !/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(language) ||
      languages.has(normalized) ||
      !record(content) ||
      !isPluginDisplayText(content.name, 120) ||
      !isPluginDisplayText(content.description, 1000) ||
      Object.keys(content).some(
        (key) => key !== "name" && key !== "description",
      )
    )
      return false;
    languages.add(normalized);
    return true;
  });
}

/** Copy only supported text fields; callers never forward arbitrary manifest objects. */
export function copyPluginPresentation(
  value: PluginPresentation,
): PluginPresentation {
  return {
    defaultLanguage: "en",
    locales: Object.fromEntries(
      Object.entries(value.locales).map(([language, content]) => [
        language,
        { name: content.name.trim(), description: content.description.trim() },
      ]),
    ),
  };
}
