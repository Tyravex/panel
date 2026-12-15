import type { useSetupWizard } from "../../model/useSetupWizard";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function PreferencesStep({
  wizard,
}: {
  wizard: ReturnType<typeof useSetupWizard>;
}) {
  const { t } = useSetupTranslation();
  const { input, setInput } = wizard;
  return (
    <>
      <div className="flex items-center gap-1.5">
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={input.registrationEnabled}
            onChange={(event) =>
              setInput((value) => ({
                ...value,
                registrationEnabled: event.target.checked,
              }))
            }
          />
          {t("registration")}
        </label>
        <InfoTip label={t("infoAbout", { field: t("registration") })}>
          {t("defaultRole")}
        </InfoTip>
      </div>
      <p className="text-sm text-text-secondary">{t("defaultRole")}</p>
      <div className="space-y-4 rounded-lg border border-border-subtle p-4">
        <h3 className="font-semibold">{t("optionalTitle")}</h3>
        <p className="text-sm text-text-secondary">{t("optionalHelp")}</p>
        {(["smtp", "mfa", "officialAddons"] as const).map((key) => (
          <div key={key} className="flex items-start gap-1.5">
            <label className="flex flex-1 items-start gap-3 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                aria-label={t(`optional_${key}`)}
                checked={input.preferences?.[key] === true}
                onChange={(event) =>
                  setInput((value) => ({
                    ...value,
                    preferences: {
                      plugins: [],
                      eggs: [],
                      smtp: false,
                      mfa: false,
                      ...value.preferences,
                      [key]: event.target.checked,
                    },
                  }))
                }
              />
              <span>
                <span className="block font-medium">
                  {t(`optional_${key}`)}
                </span>
                <span className="mt-1 block text-text-secondary">
                  {t(`optionalHelp_${key}`)}
                </span>
              </span>
            </label>
            <InfoTip label={t("infoAbout", { field: t(`optional_${key}`) })}>
              {t(`optionalHelp_${key}`)}
            </InfoTip>
          </div>
        ))}
      </div>
    </>
  );
}
