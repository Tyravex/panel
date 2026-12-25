/// <reference types="vite/client" />

import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import {
  loadBuiltInTranslations,
  type BuiltInLanguageManifest,
  type TranslationTree,
} from "./config/builtInResources";

import enManifest from "./locales/en/manifest.json";
import plManifest from "./locales/pl/manifest.json";

// Account profile and user settings keep separate translation sections.
const translationFiles = import.meta.glob<TranslationTree>(
  [
    "./locales/en/*.json",
    "./locales/pl/*.json",
    "!./locales/**/common.legacy.json",
    "!./locales/**/manifest.json",
  ],
  {
    eager: true,
    import: "default",
  },
);

const en = loadBuiltInTranslations(
  enManifest as BuiltInLanguageManifest,
  translationFiles,
);

const pl = loadBuiltInTranslations(
  plManifest as BuiltInLanguageManifest,
  translationFiles,
);

export {
  LANGUAGE_STORAGE_KEY,
  getSavedLanguage,
} from "./model/languageStorage";

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    pl: { translation: pl },
  },

  lng: "en",
  fallbackLng: "en",
  load: "currentOnly",
  defaultNS: "translation",

  returnNull: false,
  returnEmptyString: false,

  interpolation: {
    escapeValue: false,
  },

  react: {
    useSuspense: false,
  },
});

export default i18n;
