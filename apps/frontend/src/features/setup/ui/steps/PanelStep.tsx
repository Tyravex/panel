import { TimezoneSelect } from "@/shared/ui/timezone-select/TimezoneSelect";
import type { useSetupWizard } from "../../model/useSetupWizard";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupField } from "../setupStyles";
import { SetupField } from "../fields/SetupField";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function PanelStep({
  wizard,
}: {
  wizard: ReturnType<typeof useSetupWizard>;
}) {
  const { t } = useSetupTranslation();
  const { input, setInput } = wizard;
  return (
    <>
      <SetupField label={t("panelName")} help={t("panelNameHelp")}>
        {(id) => (
          <>
            <input
              id={id}
              required
              maxLength={60}
              className={setupField}
              value={input.panelName}
              onChange={(event) =>
                setInput((value) => ({
                  ...value,
                  panelName: event.target.value,
                }))
              }
            />
          </>
        )}
      </SetupField>
      <SetupField label={t("language")} help={t("defaultLanguageHelp")}>
        {(id) => (
          <>
            <select
              id={id}
              className={setupField}
              value={input.language}
              onChange={(event) =>
                setInput((value) => ({
                  ...value,
                  language: event.target.value as "en" | "pl",
                }))
              }
            >
              <option value="en">English</option>
              <option value="pl">Polski</option>
            </select>
          </>
        )}
      </SetupField>
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-sm font-medium">
          <span>{t("timeZone")}</span>
          <InfoTip label={t("infoAbout", { field: t("timeZone") })}>
            {t("timeZoneHelp")}
          </InfoTip>
        </div>
        <TimezoneSelect
          value={input.timeZone}
          onChange={(timeZone) => setInput((value) => ({ ...value, timeZone }))}
        />
      </div>
    </>
  );
}
