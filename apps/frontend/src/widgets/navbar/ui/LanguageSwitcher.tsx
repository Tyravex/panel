import { useLanguageOptions } from "@/shared/i18n/hooks/useLanguageOptions";
import { useUser } from "@/shared/store/user";
import { LanguageSelect } from "@/shared/ui/LanguageSelect";
import { AlertCircle, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export const LanguageSwitcher = () => {
  const { t } = useTranslation();
  const language = useUser((state) => state.activeLanguage);
  const updateLanguage = useUser((state) => state.updateLanguage);
  const syncActiveLanguage = useUser((state) => state.syncActiveLanguage);
  const {
    options: languages,
    loading: isLoading,
    loadError: hasLoadError,
    refresh,
  } = useLanguageOptions(syncActiveLanguage);
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const selectLanguage = async (code: string) => {
    if (savingRef.current || isLoading) {
      return;
    }

    const option = languages.find((item) => item.code === code);

    if (!option || !option.enabled) {
      return;
    }

    if (code === language) {
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    setHasError(false);

    try {
      await updateLanguage(code);

      if (mountedRef.current) {
        // The shared selector restores focus after a choice.
      }
    } catch {
      if (mountedRef.current) {
        setHasError(true);
      }
    } finally {
      savingRef.current = false;

      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  return (
    <div>
      <p className="mb-2 flex items-center gap-2 px-1 text-xs font-medium text-text-secondary">
        <Languages size={14} aria-hidden="true" />
        {t("Navbar.ProfileDropdown.language")}
      </p>
      <LanguageSelect
        options={languages}
        value={language}
        busy={isLoading || isSaving}
        disabled={isSaving}
        appearance="profile"
        label={t("Navbar.ProfileDropdown.language")}
        disabledLabel={t("language.pluginDisabled")}
        onOpen={() => {
          setHasError(false);
          void refresh();
        }}
        onChange={(code) => void selectLanguage(code)}
      />
      {(hasLoadError || hasError) && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300"
        >
          <AlertCircle size={16} aria-hidden="true" />
          {t(hasLoadError ? "language.loadError" : "language.saveError")}
        </p>
      )}
    </div>
  );
};
