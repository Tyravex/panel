import { useLanguageOptions } from "@/shared/i18n/hooks/useLanguageOptions";
import { useUser } from "@/shared/store/user";
import { LanguageSelect } from "@/shared/ui/LanguageSelect";
import { useTranslation } from "react-i18next";

export const AuthLanguageSwitcher = () => {
  const { t } = useTranslation();
  const language = useUser((state) => state.activeLanguage);
  const setLanguage = useUser((state) => state.setLanguage);
  const syncActiveLanguage = useUser((state) => state.syncActiveLanguage);
  const { options, loading, refresh } = useLanguageOptions(syncActiveLanguage);
  return (
    <LanguageSelect
      options={options}
      value={language}
      busy={loading}
      label={t("Navbar.ProfileDropdown.language")}
      disabledLabel={t("language.pluginDisabled")}
      onOpen={() => {
        void refresh();
      }}
      onChange={(code) => {
        if (code !== useUser.getState().language) setLanguage(code);
      }}
    />
  );
};
