import type { ConfigurationFieldRenderer } from "@/features/admin-settings/system/components/ConfigurationEditor";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { usePanelReleases } from "../hooks/usePanelUpdates";
import { PanelUpdateSettingsFields } from "./PanelUpdateSettingsFields";
import { PanelExecutorHelp } from "./PanelExecutorHelp";

export const PanelUpdateConfiguredFields: ConfigurationFieldRenderer = (
  props,
) => {
  return <ConfiguredFields {...props} view="all" />;
};
export const GeneralConfiguredFields: ConfigurationFieldRenderer = (props) => (
  <ConfiguredFields {...props} view="general" />
);
export const AdvancedConfiguredFields: ConfigurationFieldRenderer = (props) => (
  <ConfiguredFields {...props} view="advanced" />
);
function ConfiguredFields(
  props: ComponentProps<ConfigurationFieldRenderer> & {
    view: "general" | "advanced" | "all";
  },
) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const query = usePanelReleases(
    user?.id,
    session,
    !!user?.permissions?.includes("settings:read"),
  );
  return (
    <>
      <PanelUpdateSettingsFields
        {...props}
        executorAvailable={query.data?.executor?.available === true}
        executorReason={query.data?.executor?.reason}
        canDownload={user?.permissions?.includes("system:manage") === true}
        canInstall={
          user?.permissions?.includes("system:manage") === true &&
          user?.permissions?.includes("backup:create") === true
        }
      />
      {props.view !== "advanced" && (
        <details className="rounded-xl border border-border-subtle p-4">
          <summary className="cursor-pointer text-sm">
            {t("panelUpdates.hostHelp.title")}
          </summary>
          <div className="mt-4">
            <PanelExecutorHelp status={query.data?.executor} />
          </div>
        </details>
      )}
    </>
  );
}
