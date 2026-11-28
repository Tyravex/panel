import { ServiceSchedules } from "../schedules/ServiceSchedules";
import { ServiceDomains } from "@/features/domains/ServiceDomains";
import { hasNpmTermination, runtimeLogLines } from "./console/runtimeLogLines";
import { workspaceError } from "./lib/workspaceError";
import { RuntimeFileExplorer } from "@/features/service-files/components/RuntimeFileExplorer";
import { ServiceBackups } from "./components/ServiceBackups";
import { useServiceRuntime } from "./hooks/useServiceRuntime";
import { useServiceLogs } from "./hooks/useServiceLogs";
import { useRuntimeFreshness } from "./hooks/useRuntimeFreshness";
import { type ReactNode } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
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
import {
  ServiceConsole,
  type ServiceConsoleLine,
} from "./console/ServiceConsole";

export interface ServiceWorkspaceProps {
  service: WorkspaceService;
  overview?: ReactNode;
  actions?: ReactNode;
  supportAction?: ReactNode;
  supportBanner?: ReactNode;
  readings?: ServiceResourceReadings;
  consoleLines?: ServiceConsoleLine[];
  consoleConnected?: boolean;
}

export function ServiceWorkspace({
  service,
  overview,
  actions,
  supportAction,
  supportBanner,
  readings,
  consoleLines,
  consoleConnected,
}: ServiceWorkspaceProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const guard = useUnsavedChanges(false);
  const { preferences, update, reset, syncError } = useWorkspacePreferences();
  const profile = resolveWorkspaceProfile(
    service.category?.key,
    service.egg?.key,
  );
  const section = (params.get("section") ?? "overview") as ServiceSection;
  const selected = profile.sections.includes(section) ? section : "overview";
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
    if (value === "environment")
      navigate(`/services/${service.id}/environment`);
    else setParams(value === "overview" ? {} : { section: value });
  };
  const isInstalled = service.installStatus === "INSTALLED";
  const navigation = (
    <ServiceWorkspaceNavigation
      profile={profile}
      section={selected}
      onSelect={(value) => guard.requestAction(() => setSection(value))}
      orientation={preferences.navigation}
      advanced={preferences.advanced}
      compact={preferences.compact}
    />
  );
  const content =
    selected === "overview" ? (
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
        <ServiceConsole
          preferences={preferences}
          onChange={update}
          lines={consoleLines}
          connected={consoleConnected}
        />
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
  const grid =
    preferences.navigation === "side"
      ? preferences.showResources
        ? "xl:grid-cols-[190px_minmax(0,1fr)_260px]"
        : "xl:grid-cols-[190px_minmax(0,1fr)]"
      : preferences.showResources
        ? "xl:grid-cols-[minmax(0,1fr)_260px]"
        : "";
  return (
    <div
      className={`min-w-0 ${preferences.compact ? "space-y-3" : "space-y-5"}`}
    >
      {supportBanner}
      <ServiceWorkspaceHeader
        service={service}
        runtimeRunning={fresh ? runtime.data.running : undefined}
        profile={profile}
        preferences={preferences}
        onChange={update}
        onReset={reset}
        actions={isInstalled ? actions : undefined}
        supportAction={supportAction}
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
          {preferences.navigation === "top" && navigation}
          <div className={`grid items-start gap-4 ${grid}`}>
            {preferences.showResources && (
              <div className="order-2 min-w-0 xl:order-3 xl:sticky xl:top-5">
                <ServiceResourceSidebar
                  limits={service}
                  readings={readings}
                  compact={preferences.compact}
                />
              </div>
            )}
            <main className="order-3 min-w-0 space-y-4 xl:order-2">
              {content}
            </main>
            {preferences.navigation === "side" && (
              <div className="order-1 min-w-0 xl:order-1 xl:sticky xl:top-5">
                {navigation}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
