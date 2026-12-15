export type TranslationTree = Record<string, unknown>;

export interface BuiltInLanguageManifest {
  schemaVersion: 1;
  code: string;
  name: string;
  nativeName: string;
  type: "built-in";
  translations: {
    namespace: "translation";
    files: string[];
  };
}

export const loadBuiltInTranslations = (
  manifest: BuiltInLanguageManifest,
  translationFiles: Record<string, TranslationTree>,
): TranslationTree => {
  const translations: TranslationTree = {};

  for (const filename of manifest.translations.files) {
    if (
      !filename.endsWith(".json") ||
      filename.includes("/") ||
      filename.includes("\\") ||
      filename === "manifest.json" ||
      filename === "common.legacy.json"
    ) {
      throw new Error(
        `Invalid translation file in ${manifest.code}: ${filename}`,
      );
    }

    const path = `./locales/${manifest.code}/${filename}`;
    const resource = translationFiles[path];

    if (!resource) {
      throw new Error(`Missing translation file: ${path}`);
    }

    const section = filename.slice(0, -".json".length);

    if (
      Object.keys(resource).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(resource, section)
    ) {
      throw new Error(`Invalid translation section structure: ${path}`);
    }

    if (Object.prototype.hasOwnProperty.call(translations, section)) {
      throw new Error(
        `Duplicate translation section: ${manifest.code}/${section}`,
      );
    }

    translations[section] = resource[section];
  }

  return translations;
};
