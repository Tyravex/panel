import { LanguageSelect } from "@/shared/ui/LanguageSelect";
import { LANGUAGE_STORAGE_KEY } from "@/shared/i18n/model/languageStorage";
import { useSetupTranslation } from "../model/useSetupTranslation";

const languages = [
  { code: "en", name: "English", enabled: true },
  { code: "pl", name: "Polski", enabled: true },
] as const;

export function SetupLanguageSwitcher({
  onChange,
}: {
  onChange: (language: "en" | "pl") => void;
}) {
  const { t, i18n } = useSetupTranslation();
  const selected = (i18n.resolvedLanguage ?? i18n.language)?.startsWith("pl")
    ? "pl"
    : "en";
  return (
    <LanguageSelect
      appearance="setup"
      options={languages}
      value={selected}
      label={t("language")}
      onChange={(code) => {
        if (code !== "en" && code !== "pl") return;
        void i18n.changeLanguage(code);
        onChange(code);
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
        } catch {
          /* Language switching remains available without browser storage. */
        }
      }}
    />
  );
}
