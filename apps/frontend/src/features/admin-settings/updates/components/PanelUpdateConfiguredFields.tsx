import type { ConfigurationFieldRenderer } from "../../system/components/ConfigurationEditor";
import { useAuthStore } from "@/app/store/auth.store";
import { usePanelReleases } from "../hooks/usePanelUpdates";
import { PanelUpdateSettingsFields } from "./PanelUpdateSettingsFields";

export const PanelUpdateConfiguredFields: ConfigurationFieldRenderer = (
  props,
) => {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const query = usePanelReleases(
    user?.id,
    session,
    !!user?.permissions?.includes("settings:read"),
  );
  return (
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
  );
};
