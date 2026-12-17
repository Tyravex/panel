import { ServiceIdentityIcon } from "../../identity/ServiceIdentityIcon";
import { hasServicePermission } from "../navigation/sectionPermission";
import { WorkspaceConnection } from "./WorkspaceConnection";
import { ArtworkBackdrop } from "@/features/artwork/preview/ArtworkBackdrop";
import { useServiceArtwork } from "@/features/artwork/hooks/useServiceArtwork";
import type { ServiceSoftwareIdentity } from "@shared/types";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ServiceStatus } from "../../components/ServiceStatus";
import type { WorkspaceProfile } from "../profiles/workspaceProfiles";
import type { WorkspaceService } from "../service-workspace.types";
import { WorkspaceHeaderMenu } from "./WorkspaceHeaderMenu";
import { WorkspaceSoftwareIdentity } from "./WorkspaceSoftwareIdentity";
import { ServicePowerStatus } from "../../lifecycle/components/ServicePowerStatus";
import { servicePowerState } from "../../lifecycle/lib/servicePowerState";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";

export function ServiceWorkspaceHeader({
  service,
  profile,
  preferences,
  onChange,
  onReset,
  actions,
  extensionActions,
  runtimeRunning,
  identity,
}: {
  service: WorkspaceService;
  profile: WorkspaceProfile;
  preferences: WorkspacePreferences;
  onChange: (patch: Partial<WorkspacePreferences>) => void;
  onReset: () => void;
  actions?: ReactNode;
  extensionActions?: ReactNode;
  runtimeRunning?: boolean;
  identity?: ServiceSoftwareIdentity;
}) {
  const { t } = useTranslation();
  const artwork = useServiceArtwork(service.id).data?.effective;
  return (
    <header
      data-profile={profile.id}
      className="relative isolate overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br from-primary/10 via-surface to-surface"
    >
      <ArtworkBackdrop
        assetId={
          hasServicePermission(service, "service:appearance:view")
            ? artwork?.bannerAssetId
            : undefined
        }
      />
      <div
        className={`relative flex flex-wrap items-center justify-between gap-5 ${preferences.compact ? "p-4 sm:min-h-32" : "p-5 sm:min-h-40 sm:px-6 sm:py-5"}`}
      >
        <div className="flex min-w-0 items-center gap-4">
          <ServiceIdentityIcon
            id={service.id}
            profile={profile}
            assetId={
              hasServicePermission(service, "service:appearance:view")
                ? artwork?.iconAssetId
                : undefined
            }
            installed={
              service.installStatus === "INSTALLED" &&
              hasServicePermission(service, "service:appearance:view")
            }
            running={runtimeRunning}
            loadMinecraft
          />
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              {t(`services.workspace.profiles.${profile.id}.title`)}
            </p>
            <h1 className="break-words text-2xl font-bold text-text-primary">
              {service.name}
            </h1>
            {hasServicePermission(service, "service:software:view") && (
              <WorkspaceSoftwareIdentity
                service={service}
                identity={identity}
              />
            )}
            {hasServicePermission(service, "service:network:view") && (
              <WorkspaceConnection
                address={service.connectionAddress}
                context={{ id: service.id, name: service.name }}
              />
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-start gap-3 sm:ml-auto">
          <div className="min-w-0 space-y-2">
            {service.installStatus !== "INSTALLED" && (
              <ServiceStatus
                kind="installation"
                status={service.installStatus}
              />
            )}
            {service.installStatus === "INSTALLED" && !actions && (
              <ServicePowerStatus state={servicePowerState(runtimeRunning)} />
            )}
            {actions}
          </div>
          <div className="flex items-center gap-2">
            <WorkspaceHeaderMenu
              minecraft={profile.id === "minecraft"}
              access={service.access}
              id={service.id}
              installed={service.installStatus === "INSTALLED"}
              preferences={preferences}
              onChange={onChange}
              onReset={onReset}
            />
            {extensionActions}
          </div>
        </div>
      </div>
    </header>
  );
}
