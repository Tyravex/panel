import { SETUP_LOGIN_PATH } from "../model/setupNavigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSetupTranslation } from "../model/useSetupTranslation";
import type { SetupStatus } from "@shared/types";
import { setupStatus } from "../api/setup.api";
import { SetupPage } from "./SetupPage";
import { InstanceDefaultsContext } from "@/shared/config/instanceDefaults";
import { SetupLayout } from "./layout/SetupLayout";
import { SetupLanguageSwitcher } from "./SetupLanguageSwitcher";
import { setupButton } from "./setupStyles";
import {
  getSavedLanguage,
  LANGUAGE_STORAGE_KEY,
} from "@/shared/i18n/model/languageStorage";
export function SetupBoundary({ children }: { children: ReactNode }) {
  const { t, i18n } = useSetupTranslation();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void setupStatus(controller.signal)
      .then(async (result) => {
        if (controller.signal.aborted) return;
        if (result.required) {
          // Built-in resources are available before the normal language API starts.
          await i18n.changeLanguage(getSavedLanguage() === "pl" ? "pl" : "en");
        } else {
          try {
            if (!localStorage.getItem(LANGUAGE_STORAGE_KEY))
              await i18n.changeLanguage(result.defaultLanguage);
          } catch {
            /* Storage can be disabled by the browser. */
          }
        }
        if (controller.signal.aborted) return;
        setStatus(result);
        if (!result.required && window.location.pathname === "/setup")
          window.location.replace(SETUP_LOGIN_PATH);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt, i18n]);
  if (error)
    return (
      <SetupLayout
        title={t("title")}
        description={t("subtitle")}
        languageSwitcher={<SetupLanguageSwitcher onChange={() => undefined} />}
      >
        <section className="setup-card">
          <p role="alert">{t("setupUnavailable")}</p>
          <button
            className={`${setupButton} mt-4`}
            onClick={() => {
              setError(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t("retry")}
          </button>
        </section>
      </SetupLayout>
    );
  if (!status)
    return (
      <SetupLayout
        title={t("title")}
        description={t("subtitle")}
        languageSwitcher={<SetupLanguageSwitcher onChange={() => undefined} />}
      >
        <div role="status" className="setup-card">
          {t("loading")}
        </div>
      </SetupLayout>
    );
  return status.required ? (
    <SetupPage />
  ) : (
    <InstanceDefaultsContext.Provider
      value={{ language: status.defaultLanguage, timeZone: status.timeZone }}
    >
      {children}
    </InstanceDefaultsContext.Provider>
  );
}
