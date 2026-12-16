import { CheckCircle2, LoaderCircle } from "lucide-react";
import { useSetupWizard } from "../model/useSetupWizard";
import { useSetupTranslation } from "../model/useSetupTranslation";
import { SETUP_LOGIN_PATH } from "../model/setupNavigation";
import { EnvironmentStep } from "./steps/EnvironmentStep";
import { OwnerStep } from "./steps/OwnerStep";
import { PanelStep } from "./steps/PanelStep";
import { PreferencesStep } from "./steps/PreferencesStep";
import { ReviewStep } from "./steps/ReviewStep";
import { setupButton, setupSecondaryButton } from "./setupStyles";
import { SetupLanguageSwitcher } from "./SetupLanguageSwitcher";
import { SetupErrorNotice } from "./SetupErrorNotice";
import { SetupLayout } from "./layout/SetupLayout";
import { SetupSteps } from "./layout/SetupSteps";
const screens = [
  EnvironmentStep,
  OwnerStep,
  PanelStep,
  PreferencesStep,
  ReviewStep,
];
export function SetupPage() {
  const { t } = useSetupTranslation();
  const wizard = useSetupWizard();
  const { setInput, busy, step } = wizard;
  // Numeric translation keys work with both legacy built-in arrays and object-only plugin resources.
  const steps = screens.map((_, index) => t(`steps.${index}`));
  const Screen = screens[step];
  return (
    <SetupLayout
      title={wizard.complete ? undefined : t("title")}
      description={t("subtitle")}
      languageSwitcher={
        <SetupLanguageSwitcher
          onChange={(language) => setInput((value) => ({ ...value, language }))}
        />
      }
    >
      {wizard.complete ? (
        <section className="setup-card" role="status">
          <CheckCircle2 className="mb-4 text-emerald-400" />
          <h1 className="text-2xl font-bold">{t("complete")}</h1>
          <p className="mt-3">{t("starting")}</p>
          <p className="mt-3 text-text-secondary">{t("nextSteps")}</p>
          <a className={`${setupButton} mt-6`} href={SETUP_LOGIN_PATH}>
            {t("login")}
          </a>
        </section>
      ) : (
        <>
          <SetupSteps labels={steps} current={step} label={t("title")} />
          <form
            className="setup-card"
            onSubmit={(event) => {
              event.preventDefault();
              if (step === 4) void wizard.submit();
              else wizard.next();
            }}
          >
            <h2>{steps[step]}</h2>
            <SetupErrorNotice
              error={wizard.retrySeconds > 0 ? "rateLimited" : wizard.error}
              retrySeconds={wizard.retrySeconds}
            />
            <fieldset disabled={busy} className="setup-fieldset">
              <Screen wizard={wizard} />
            </fieldset>
            <footer className="setup-actions">
              <button
                type="button"
                disabled={step === 0 || busy}
                onClick={() => wizard.setStep((value) => value - 1)}
                className={setupSecondaryButton}
              >
                {t("back")}
              </button>
              <button
                type="submit"
                disabled={
                  busy ||
                  (step === 4 && wizard.retrySeconds > 0) ||
                  (step === 0 && !wizard.checks?.ready)
                }
                className={`${setupButton} flex items-center gap-2`}
              >
                {busy && <LoaderCircle size={16} className="animate-spin" />}
                {t(busy ? "busy" : step === 4 ? "install" : "next")}
              </button>
            </footer>
          </form>
        </>
      )}
    </SetupLayout>
  );
}
