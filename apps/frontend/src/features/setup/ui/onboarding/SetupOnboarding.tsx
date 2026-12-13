import { useState } from "react";
import { Link } from "react-router-dom";
import { useSetupOnboarding } from "../../model/useSetupOnboarding";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { SetupLayout } from "../layout/SetupLayout";
import { setupButton, setupSecondaryButton } from "../setupStyles";
import { OfficialAddons } from "./OfficialAddons";
import { OwnerMfaSetup } from "./OwnerMfaSetup";
import { SmtpSetup } from "./SmtpSetup";

export function SetupOnboarding({
  sessionKey,
  permissions,
}: {
  sessionKey: string;
  permissions: readonly string[];
}) {
  const { t } = useSetupTranslation();
  const model = useSetupOnboarding(sessionKey);
  const [open, setOpen] = useState<"smtp" | "mfa" | null>(null);
  const preferences = model.preferences;
  return (
    <SetupLayout
      embedded
      title={t("onboardingTitle")}
      description={t("onboardingHelp")}
    >
      {model.state.isPending ? (
        <section role="status" className="setup-card">
          {t("loading")}
        </section>
      ) : model.state.isError || !preferences || !model.state.data ? (
        <section className="setup-card">
          <p role="alert">{t("loadError")}</p>
          <button
            type="button"
            className={`${setupButton} mt-4`}
            onClick={() => void model.state.refetch()}
          >
            {t("retry")}
          </button>
        </section>
      ) : (
        <>
          {model.state.data.completed && (
            <p role="status" className="text-emerald-300">
              {t("checklistCompleted")}
            </p>
          )}
          {model.error && (
            <p role="alert" className="setup-alert">
              {t("itemError")}
            </p>
          )}
          <section className="setup-card space-y-4">
            <h2>{t("optionalTitle")}</h2>
            {(["smtp", "mfa", "officialAddons"] as const).map((key) => (
              <label key={key} className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={preferences[key] === true}
                  disabled={model.busy}
                  onChange={(event) =>
                    model.change({ [key]: event.target.checked })
                  }
                />
                {t(`optional_${key}`)}
              </label>
            ))}
            <div className="setup-actions">
              <button
                className={setupButton}
                type="button"
                disabled={model.busy}
                onClick={() => void model.save()}
              >
                {t("savePreferences")}
              </button>
              <button
                className={setupSecondaryButton}
                type="button"
                disabled={model.busy}
                onClick={() => void model.refresh()}
              >
                {t("refreshChecklist")}
              </button>
            </div>
            {model.saved && <p role="status">{t("preferencesSaved")}</p>}
          </section>
          {preferences.smtp && (
            <section className="setup-card">
              <button
                className={setupSecondaryButton}
                type="button"
                onClick={() => setOpen(open === "smtp" ? null : "smtp")}
              >
                {t("configureSmtp")}
              </button>
              {open === "smtp" && (
                <div className="mt-4">
                  <SmtpSetup
                    sessionKey={sessionKey}
                    permissions={permissions}
                  />
                </div>
              )}
            </section>
          )}
          {preferences.mfa && (
            <section className="setup-card">
              <button
                className={setupSecondaryButton}
                type="button"
                onClick={() => setOpen(open === "mfa" ? null : "mfa")}
              >
                {t("configureMfa")}
              </button>
              {open === "mfa" && (
                <div className="mt-4">
                  <OwnerMfaSetup sessionKey={sessionKey} />
                </div>
              )}
            </section>
          )}
          {preferences.officialAddons && <OfficialAddons model={model} />}
          <footer className="setup-actions">
            <button
              type="button"
              className={setupButton}
              disabled={
                model.busy ||
                model.state.data.items.some((item) => item.status === "RUNNING")
              }
              onClick={() => void model.finish()}
            >
              {t("finishOnboarding")}
            </button>
            <Link className={setupSecondaryButton} to="/dashboard">
              {t("continueDashboard")}
            </Link>
          </footer>
        </>
      )}
    </SetupLayout>
  );
}
