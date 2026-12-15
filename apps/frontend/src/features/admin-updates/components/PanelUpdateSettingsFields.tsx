import { useTranslation } from "react-i18next";
import type { PanelUpdateSettings } from "@shared/types";
import { GeneralUpdatePolicy } from "./policy/GeneralUpdatePolicy";
import { AdvancedUpdatePolicy } from "./policy/AdvancedUpdatePolicy";
import type { UpdatePolicyProps } from "./policy/types";

export function PanelUpdateSettingsFields({
  value,
  view = "all",
  ...props
}: Omit<UpdatePolicyProps, "settings"> & {
  value: Record<string, unknown>;
  view?: "general" | "advanced" | "all";
}) {
  const { t } = useTranslation();
  const settings = value as unknown as PanelUpdateSettings;
  return (
    <fieldset disabled={props.disabled} className="min-w-0 space-y-5">
      {view !== "advanced" && (
        <GeneralUpdatePolicy {...props} settings={settings} />
      )}
      {view === "advanced" && (
        <AdvancedUpdatePolicy {...props} settings={settings} />
      )}
      {view === "all" && (
        <details className="rounded-xl border border-border-subtle p-4">
          <summary className="cursor-pointer font-semibold">
            {t("panelUpdates.advanced")}
          </summary>
          <div className="mt-5">
            <AdvancedUpdatePolicy {...props} settings={settings} />
          </div>
        </details>
      )}
    </fieldset>
  );
}
