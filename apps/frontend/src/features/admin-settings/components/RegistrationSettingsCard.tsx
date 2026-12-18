import { Check, Loader2, UserRoundPlus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRegistrationSettings } from "../hooks/useRegistrationSettings";
import { RegistrationInfoTooltip } from "./RegistrationInfoTooltip";
import { SettingsStatusBadge } from "./SettingsStatusBadge";
import { settingsStyles } from "./settingsStyles";

export const RegistrationSettingsCard = () => {
  const { t } = useTranslation();

  const {
    registrationEnabled,
    loading,
    loadFailed,
    saving,
    error,
    success,
    toggleRegistration,
  } = useRegistrationSettings();

  return (
    <section className={settingsStyles.card}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className={settingsStyles.icon}>
            <UserRoundPlus size={20} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className={settingsStyles.title}>
                {t("adminSettings.registrationTitle")}
              </h2>

              <RegistrationInfoTooltip />
            </div>

            <p className="mt-1 text-sm text-text-secondary">
              {t("adminSettings.registrationDescription")}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-4 border-t border-white/10 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          {loading ? (
            <span className="flex items-center gap-2 text-sm text-text-secondary">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              {t("adminSettings.loading")}
            </span>
          ) : loadFailed ? (
            <span className="text-sm text-red-400">
              {t("adminSettings.loadError")}
            </span>
          ) : (
            <SettingsStatusBadge
              tone={registrationEnabled ? "positive" : "negative"}
            >
              {registrationEnabled ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <X size={15} aria-hidden="true" />
              )}

              {registrationEnabled
                ? t("adminSettings.enabled")
                : t("adminSettings.disabled")}
            </SettingsStatusBadge>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={registrationEnabled}
            aria-label={t("adminSettings.registrationTitle")}
            aria-busy={saving}
            onClick={() => void toggleRegistration()}
            disabled={loading || loadFailed || saving}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${
              registrationEnabled ? "bg-status-success" : "bg-status-danger"
            }`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-all ${
                registrationEnabled ? "left-7" : "left-1"
              }`}
            />
          </button>
        </div>
      </div>

      {saving && (
        <p className="mt-4 text-sm text-text-secondary">
          {t("adminSettings.saving")}
        </p>
      )}

      {error && !loadFailed && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="mt-4 text-sm text-emerald-400">
          {success}
        </p>
      )}
    </section>
  );
};
