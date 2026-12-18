import { useContext, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useServiceDetails } from "../../hooks/useServiceDetails";
import { ServiceWorkspaceHeader } from "../components/ServiceWorkspaceHeader";
import { ServiceWorkspaceNavigation } from "../components/ServiceWorkspaceNavigation";
import { useWorkspacePreferences } from "../preferences/useWorkspacePreferences";
import { resolveWorkspaceProfile } from "../profiles/workspaceProfiles";
import { useServiceRuntime } from "../hooks/useServiceRuntime";
import { useRuntimeFreshness } from "../hooks/useRuntimeFreshness";
import { useServiceSoftware } from "../../software/hooks/useServiceSoftware";
import type {
  WorkspaceService,
  ServiceSection,
} from "../service-workspace.types";
import { canUseServiceSection } from "../navigation/sectionPermission";
import { ServicePermissionNotice } from "../../access/ServicePermissionNotice";
import { ServiceAccessContext } from "../../access/ServiceAccessContext";

export function ServiceWorkspacePageShell({
  id,
  service,
  section,
  children,
}: {
  id: string;
  service?: WorkspaceService;
  section: ServiceSection;
  children: ReactNode;
}) {
  const query = useServiceDetails(service ? undefined : id);
  const { t } = useTranslation();
  const inherited = useContext(ServiceAccessContext);
  const supplied = service ?? query.service;
  const value =
    supplied && inherited?.id === supplied.id
      ? { ...supplied, access: inherited.access }
      : supplied;
  if (!value)
    return (
      <p role={query.showError || query.isNotFound ? "alert" : "status"}>
        {t(
          query.showError || query.isNotFound
            ? "common.error"
            : "common.loading",
        )}
      </p>
    );
  return (
    <LoadedPageShell service={value} section={section}>
      {children}
    </LoadedPageShell>
  );
}

function LoadedPageShell({
  service,
  section,
  children,
}: {
  service: WorkspaceService;
  section: ServiceSection;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const guard = useUnsavedChanges(false);
  const { preferences, update, reset } = useWorkspacePreferences();
  const installed = service.installStatus === "INSTALLED";
  const software = useServiceSoftware(
    service.id,
    installed && canUseServiceSection(service, "software"),
  );
  const runtime = useServiceRuntime(service.id, installed);
  const fresh = useRuntimeFreshness(runtime.dataUpdatedAt);
  const profile = resolveWorkspaceProfile(
    service.category?.key,
    service.egg?.key,
    software.data?.identity,
    service.isMinecraft,
  );
  return (
    <ServiceAccessContext.Provider value={service}>
      <div className="space-y-5">
        <Link
          to={`/services/${service.id}`}
          className="inline-flex items-center gap-2 text-sm text-primary"
        >
          <ArrowLeft size={16} />
          {t("services.workspace.console.title")}
        </Link>
        <ServiceWorkspaceHeader
          service={service}
          profile={profile}
          preferences={preferences}
          onChange={update}
          onReset={reset}
          runtimeRunning={
            runtime.isSuccess && !runtime.isError && fresh
              ? runtime.data.running
              : undefined
          }
          identity={software.data?.identity}
        />
        <div
          className={
            preferences.navigation === "side"
              ? "grid min-w-0 gap-4 lg:grid-cols-[180px_minmax(0,1fr)]"
              : "space-y-4"
          }
        >
          <ServiceWorkspaceNavigation
            profile={profile}
            section={section}
            orientation={preferences.navigation}
            allowed={(value) => canUseServiceSection(service, value)}
            compact={preferences.compact}
            advanced={preferences.advanced}
            onSelect={(value) =>
              guard.requestAction(() =>
                navigate(
                  value === "network" ||
                    value === "appearance" ||
                    value === "notifications"
                    ? `/services/${service.id}/configuration?tab=${value}`
                    : value === "settings"
                      ? `/services/${service.id}/configuration`
                      : value === "software"
                        ? `/services/${service.id}/${profile.id === "minecraft" ? "version" : "software"}`
                        : value === "environment"
                          ? `/services/${service.id}/environment`
                          : [
                                "members",
                                "databases",
                                "operations",
                                "sftp",
                              ].includes(value)
                            ? `/services/${service.id}/${value}`
                            : `/services/${service.id}${value === "overview" ? "" : `?section=${value}`}`,
                ),
              )
            }
          />
          <div className="min-w-0 space-y-5">
            {canUseServiceSection(service, section) ? (
              children
            ) : (
              <ServicePermissionNotice />
            )}
          </div>
        </div>
      </div>
    </ServiceAccessContext.Provider>
  );
}
