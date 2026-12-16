import type { PluginCompatibility, PluginCompatibilityResult } from "@shared/types";
import { PLUGIN_API_VERSION } from "@shared/types";
import { PANEL_BUILD } from "@/shared/config/panel-build";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";

/** Host requirements describe declared compatibility, not validation of the downloaded archive. */
export function MarketplaceCompatibility({ declaration, result }: {
  declaration?: PluginCompatibility;
  result: PluginCompatibilityResult;
}) {
  const { t } = usePluginManagementTranslation();
  const legacy = result.code === "LEGACY";
  const reason = result.code === "API_MISMATCH" ? "marketplaceCompatibilityReason_API_MISMATCH"
    : result.code === "PANEL_TOO_OLD" ? "marketplaceCompatibilityReason_PANEL_TOO_OLD"
    : result.code === "PANEL_VERSION_UNKNOWN" ? "marketplaceCompatibilityReason_PANEL_VERSION_UNKNOWN"
    : "marketplaceCompatibilityReason_INVALID";
  const requirements = [
    [t("marketplaceHostVersion"), PANEL_BUILD.version],
    [t("marketplaceMinimumVersion"), !declaration
      ? t("marketplaceNotDeclared")
      : declaration.minimumPanelVersion === "0.0.0"
        ? t("marketplaceNoMinimum") : declaration.minimumPanelVersion],
    [t("marketplaceRequiredApi"), declaration?.pluginApiVersion ?? t("marketplaceNotDeclared")],
    [t("marketplaceHostApi"), PLUGIN_API_VERSION],
  ];
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${legacy ? "bg-status-warning" : result.compatible ? "bg-status-success" : "bg-status-danger"}`} />
      <span>{t(legacy ? "marketplaceCompatibilityUnknown" : result.compatible ? "marketplaceCompatible" : "marketplaceIncompatible")}</span>
      <InfoTip label={t("marketplaceCompatibilityInfo")}>
        <div className="space-y-2">
          <dl className="space-y-1">
            {requirements.map(([label, value]) => (
              <div key={label}>
                <dt className="inline">{label}: </dt>
                <dd className="inline">{value}</dd>
              </div>
            ))}
          </dl>
          {!legacy && !result.compatible && <p>{t(reason)}</p>}
          <p>{t("marketplaceDeclarationHelp")}</p>
        </div>
      </InfoTip>
    </div>
  );
}
