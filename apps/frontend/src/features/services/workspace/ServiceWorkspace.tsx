import { ServiceSchedules } from "../schedules/ServiceSchedules";
import {
  canUseServiceSection,
  isServiceSectionReadOnly,
  hasServicePermission,
} from "./navigation/sectionPermission";
import { ServicePermissionNotice } from "../access/ServicePermissionNotice";
import { ServiceAccessContext } from "../access/ServiceAccessContext";
import { MinecraftProxyConfigurationForm } from "../minecraft/proxy/MinecraftProxyConfigurationForm";
import { MinecraftExtensions } from "../minecraft/extensions/MinecraftExtensions";
import { useMinecraftExtensionView } from "../minecraft/extensions/hooks/useMinecraftExtensionView";
import { minecraftProfile } from "./profiles/minecraft/minecraft.profile";
import { ServiceInteractiveConsole } from "./console/ServiceInteractiveConsole";
import { MinecraftPlayerCount } from "../minecraft/tools/components/MinecraftPlayerCount";
import { MinecraftToolsPanel } from "../minecraft/tools/MinecraftToolsPanel";
import { useServiceSoftware } from "../software/hooks/useServiceSoftware";
import { WorkspaceShell } from "./layout/WorkspaceShell";
import { SoftwareOperationProgress } from "../software/components/SoftwareOperationProgress";
import { ServiceDomains } from "@/features/domains/ServiceDomains";
import { hasNpmTermination, runtimeLogLines } from "./console/runtimeLogLines";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { RuntimeFileExplorer } from "@/features/service-files/components/RuntimeFileExplorer";
import { ServiceBackups } from "./components/ServiceBackups";
import { useServiceRuntime } from "./hooks/useServiceRuntime";
import { useServiceLogs } from "./hooks/useServiceLogs";
import { useRuntimeFreshness } from "./hooks/useRuntimeFreshness";
import { type ReactNode } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { ServiceInstallationCenter } from "../installation/components/ServiceInstallationCenter";
import { ServiceInstallationFailure } from "../installation/components/ServiceInstallationFailure";
import type {
  ServiceSection,
  WorkspaceService,
} from "./service-workspace.types";
import { resolveWorkspaceProfile } from "./profiles/workspaceProfiles";
import { useWorkspacePreferences } from "./preferences/useWorkspacePreferences";
import { ServiceWorkspaceHeader } from "./components/ServiceWorkspaceHeader";
import { ServiceWorkspaceNavigation } from "./components/ServiceWorkspaceNavigation";
import {
  ServiceResourceSidebar,
  type ServiceResourceReadings,
} from "./components/ServiceResourceSidebar";
import { type ServiceConsoleLine } from "./console/ServiceConsole";

export interface ServiceWorkspaceProps {
  service: WorkspaceService;
  overview?: ReactNode;
  actions?:
    | ReactNode
    | ((state: {
        runtimeRunning?: boolean;
        powerBlocked: boolean;
        refreshRuntime: () => Promise<unknown>;
      }) => ReactNode);
  extensionActions?: ReactNode;
  extensionBanners?: ReactNode;
  readings?: ServiceResourceReadings;
  consoleLines?: ServiceConsoleLine[];
  consoleConnected?: boolean;
}

export function ServiceWorkspace({
  service,
  overview,
  actions,
  extensionActions,
  extensionBanners,
  readings,
  consoleLines,
  consoleConnected,
}: ServiceWorkspaceProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const guard = useUnsavedChanges(false);
  const { preferences, update, reset, syncError } = useWorkspacePreferences();
  const software = useServiceSoftware(
    service.id,
    service.installStatus === "INSTALLED" &&
      canUseServiceSection(service, "software"),
  );
  const configuredProfile = resolveWorkspaceProfile(
    service.category?.key,
    service.egg?.key,
    software.data?.identity,
    service.isMinecraft,
  );
  const extensionIdentity = useMinecraftExtensionView(
    service.id,
    configuredProfile.id === "minecraft" &&
      service.installStatus === "INSTALLED" &&
      canUseServiceSection(service, "minecraft-extensions") &&
      !canUseServiceSection(service, "software"),
  );
  const profile =
    extensionIdentity.data && configuredProfile.id === "minecraft"
      ? minecraftProfile(
          extensionIdentity.data.detectedEngine ??
            extensionIdentity.data.engine,
        )
      : configuredProfile;
  const section = (params.get("section") ?? "overview") as ServiceSection;
  const selected = profile.sections.includes(section) ? section : "overview";
  const consoleView =
    !service.access ||
    service.access.isOwner ||
    service.access.permissions.includes("service:console:view");
  const consoleSend =
    !service.access ||
    service.access.isOwner ||
    service.access.permissions.includes("service:console:send");
  const runtime = useServiceRuntime(
    service.id,
    service.installStatus === "INSTALLED",
  );
  const readingsFresh = useRuntimeFreshness(runtime.dataUpdatedAt);
  const sampleFresh = useRuntimeFreshness(
    runtime.data?.sampledAt
      ? Date.parse(runtime.data.sampledAt)
      : runtime.dataUpdatedAt,
    15000,
  );
  const fresh = runtime.isSuccess && !runtime.isError && readingsFresh;
  const logs = useServiceLogs(
    service.id,
    service.installStatus === "INSTALLED" &&
      selected === "overview" &&
      consoleView &&
      consoleLines === undefined,
  );
  const logsFresh = useRuntimeFreshness(logs.dataUpdatedAt);
  const consoleFresh = logs.isSuccess && !logs.isError && logsFresh;
  readings =
    readings ??
    (fresh
      ? {
          ...runtime.data,
          ...(runtime.data.metricsFresh === false ||
          (runtime.data.running && !sampleFresh)
            ? { cpuPercent: undefined, memoryBytes: undefined }
            : {}),
          measuredAt:
            runtime.data.sampledAt ??
            (runtime.data.metricsFresh === false
              ? undefined
              : runtime.data.measuredAt),
        }
      : undefined);
  consoleConnected = consoleConnected ?? consoleFresh;
  consoleLines =
    consoleLines ?? (consoleFresh ? runtimeLogLines(logs.data.logs ?? "") : []);
  const setSection = (value: ServiceSection) => {
    if (
      value === "network" ||
      value === "appearance" ||
      value === "notifications"
    )
      navigate(`/services/${service.id}/configuration?tab=${value}`);
    else if (value === "software")
      navigate(
        `/services/${service.id}/${profile.id === "minecraft" ? "version" : "software"}`,
      );
    else if (value === "environment")
      navigate(`/services/${service.id}/environment`);
    else if (value === "settings")
      navigate(`/services/${service.id}/configuration`);
    else if (["members", "databases", "operations", "sftp"].includes(value))
      navigate(`/services/${service.id}/${value}`);
    else setParams(value === "overview" ? {} : { section: value });
  };
  const isInstalled = service.installStatus === "INSTALLED";
  const navigation = (
    <ServiceWorkspaceNavigation
      profile={profile}
      allowed={(value) => canUseServiceSection(service, value)}
      section={selected}
      onSelect={(value) => guard.requestAction(() => setSection(value))}
      orientation={preferences.navigation}
      advanced={preferences.advanced}
      compact={preferences.compact}
    />
  );
  const content = !canUseServiceSection(service, selected) ? (
    <ServicePermissionNotice />
  ) : selected === "overview" ? (
    <>
      {overview}
      {(runtime.isError || logs.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-300"
        >
          {workspaceError(runtime.error ?? logs.error, t)}
        </p>
      )}
      {hasNpmTermination(consoleLines) && (
        <p
          role="note"
          className="rounded-xl border border-sky-400/20 bg-sky-400/5 p-4 text-sm text-sky-200"
        >
          {t("services.workspace.npmTerminationNote")}
        </p>
      )}
      {!(consoleView || consoleSend) && <ServicePermissionNotice console />}
      {(consoleView || consoleSend) && (
        <ServiceInteractiveConsole
          canView={consoleView}
          canSend={consoleSend}
          id={service.id}
          enabled={isInstalled}
          running={fresh ? runtime.data.running : undefined}
          controlsHref={
            profile.id === "minecraft" &&
            canUseServiceSection(service, "minecraft-diagnostics") &&
            (!service.access ||
              service.access.isOwner ||
              service.access.permissions.includes("service:minecraft:manage"))
              ? `/services/${service.id}?section=minecraft-diagnostics`
              : undefined
          }
          preferences={preferences}
          onChange={update}
          lines={consoleLines}
          connected={consoleConnected}
        />
      )}
      {preferences.advanced && (
        <details className="rounded-2xl border border-border-subtle bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            {t("services.workspace.technical")}
          </summary>
          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">
                {t("dashboard.services.serviceId")}
              </dt>
              <dd className="mt-1 break-all font-mono">{service.id}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">
                {t("services.configuration.egg")}
              </dt>
              <dd className="mt-1 break-all font-mono">
                {service.egg
                  ? `${service.egg.key} / ${service.egg.version ?? "-"}`
                  : "-"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-text-secondary">
            {t("services.workspace.processNote")}
          </p>
        </details>
      )}
    </>
  ) : selected === "proxy-config" && profile.id === "minecraft-proxy" ? (
    <MinecraftProxyConfigurationForm
      serviceId={service.id}
      disabled={isServiceSectionReadOnly(service, selected)}
    />
  ) : ["minecraft", "minecraft-proxy"].includes(profile.id) &&
    ["minecraft-extensions", "minecraft-modpacks"].includes(selected) ? (
    <MinecraftExtensions
      key={`${service.id}:${selected}`}
      id={service.id}
      serviceName={service.name}
      kind={
        selected === "minecraft-modpacks"
          ? "modpack"
          : profile.variant === "plugins"
            ? "plugin"
            : "mod"
      }
    />
  ) : profile.id === "minecraft" &&
    [
      "worlds",
      "players",
      "minecraft-config",
      "minecraft-identity",
      "minecraft-diagnostics",
    ].includes(selected) ? (
    <MinecraftToolsPanel id={service.id} section={selected} />
  ) : selected === "files" ? (
    <RuntimeFileExplorer serviceId={service.id} />
  ) : selected === "environment" ? (
    <Link to={`/services/${service.id}/environment`}>
      {t("adminServices.environment")}
    </Link>
  ) : selected === "domains" ? (
    <ServiceDomains serviceId={service.id} />
  ) : selected === "schedules" ? (
    <ServiceSchedules serviceId={service.id} />
  ) : selected === "backups" ? (
    <ServiceBackups
      serviceId={service.id}
      running={fresh ? runtime.data.running : undefined}
    />
  ) : (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
      <h2 className="text-xl font-semibold">
        {t("services.configuration.title")}
      </h2>
      <p className="text-sm leading-6 text-text-secondary">
        {t("services.workspace.settingsHelp")}
      </p>
      <Link
        to={`/services/${service.id}/configuration`}
        className="inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
      >
        {t("services.configuration.action")}
      </Link>
      <p className="text-xs text-text-secondary">
        {t("services.workspace.appearance.local")}
      </p>
    </section>
  );
  return (
    <ServiceAccessContext.Provider value={service}>
      <div
        className={`min-w-0 ${preferences.compact ? "space-y-3" : "space-y-5"}`}
      >
        {extensionBanners}
        <ServiceWorkspaceHeader
          service={service}
          runtimeRunning={fresh ? runtime.data.running : undefined}
          profile={profile}
          preferences={preferences}
          identity={software.data?.identity}
          onChange={update}
          onReset={reset}
          actions={
            isInstalled && actions ? (
              <fieldset disabled={!!software.data?.active}>
                {typeof actions === "function"
                  ? actions({
                      runtimeRunning: fresh ? runtime.data.running : undefined,
                      powerBlocked: !!software.data?.active,
                      refreshRuntime: runtime.refetch,
                    })
                  : actions}
              </fieldset>
            ) : undefined
          }
          extensionActions={extensionActions}
        />
        {syncError && (
          <p role="alert" className="text-sm text-amber-300">
            {t("services.appearanceProfile.saveFailed")}
          </p>
        )}
        {!isInstalled ? (
          <ServiceInstallationCenter
            serviceName={service.name}
            installStatus={service.installStatus}
          >
            {service.installStatus === "FAILED" && (
              <ServiceInstallationFailure serviceId={service.id} />
            )}
            {overview}
          </ServiceInstallationCenter>
        ) : (
          <>
            {software.data?.active && (
              <SoftwareOperationProgress operation={software.data.active} />
            )}
            <WorkspaceShell
              profile={profile}
              preferences={preferences}
              navigation={navigation}
              resources={
                hasServicePermission(service, "service:resources:view") ||
                (profile.id === "minecraft" &&
                  hasServicePermission(
                    service,
                    "service:minecraft:players:view",
                  )) ? (
                  <ServiceResourceSidebar
                    showResources={hasServicePermission(
                      service,
                      "service:resources:view",
                    )}
                    leading={
                      profile.id === "minecraft" &&
                      hasServicePermission(
                        service,
                        "service:minecraft:players:view",
                      ) ? (
                        <MinecraftPlayerCount
                          id={service.id}
                          enabled={isInstalled}
                          compact={preferences.compact}
                        />
                      ) : undefined
                    }
                    limits={service}
                    readings={readings}
                    compact={preferences.compact}
                  />
                ) : null
              }
            >
              {selected !== "overview" &&
                canUseServiceSection(service, selected) &&
                isServiceSectionReadOnly(service, selected) && (
                  <ServicePermissionNotice readOnly />
                )}
              {content}
            </WorkspaceShell>
          </>
        )}
      </div>
    </ServiceAccessContext.Provider>
  );
}
