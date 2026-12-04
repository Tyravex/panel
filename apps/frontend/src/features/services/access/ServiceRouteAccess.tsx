import type { ReactNode } from "react";
import {
  Link,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ServicePermission } from "@shared/types";
import { useServiceDetails } from "../hooks/useServiceDetails";
import type { ServiceSection } from "../workspace/service-workspace.types";
import {
  canUseServiceSection,
  hasServicePermission,
  isServiceSectionReadOnly,
} from "../workspace/navigation/sectionPermission";
import { ServiceWorkspacePageShell } from "../workspace/layout/ServiceWorkspacePageShell";
import { ServicePermissionNotice } from "./ServicePermissionNotice";
import { ServiceAccessContext } from "./ServiceAccessContext";

export function ServiceRouteAccess({
  section: requestedSection,
  permission,
  children,
}: {
  section: ServiceSection;
  permission?: ServicePermission;
  children: ReactNode;
}) {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const section =
    requestedSection === "settings"
      ? params.get("edit") === "setup"
        ? "software"
        : params.get("tab") === "network"
          ? "network"
          : params.get("tab") === "appearance" ||
              location.hash === "#service-artwork"
            ? "appearance"
            : "settings"
      : requestedSection;
  const query = useServiceDetails(id);
  const { t } = useTranslation();
  if (query.isForbidden)
    return (
      <div className="space-y-4">
        <ServicePermissionNotice />
        <Link to="/dashboard" className="text-sm text-primary">
          {t("services.access.backDashboard")}
        </Link>
      </div>
    );
  if (!query.service || query.showError)
    return (
      <p role={query.showError || query.isNotFound ? "alert" : "status"}>
        {t(
          query.showError || query.isNotFound
            ? "common.error"
            : "common.loading",
        )}
      </p>
    );
  const service = query.service;
  if (
    !canUseServiceSection(service, section) ||
    (permission && !hasServicePermission(service, permission))
  )
    return (
      <ServiceWorkspacePageShell id={id} service={service} section={section}>
        <ServicePermissionNotice />
      </ServiceWorkspacePageShell>
    );
  return (
    <ServiceAccessContext.Provider value={service}>
      {isServiceSectionReadOnly(service, section) && (
        <ServicePermissionNotice readOnly />
      )}
      {children}
    </ServiceAccessContext.Provider>
  );
}
