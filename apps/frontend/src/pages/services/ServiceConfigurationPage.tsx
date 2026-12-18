import {
  ServiceModuleSettings,
  ServiceSoftwareSetup,
} from "@/features/services/settings/ServiceModuleSettings";
import { useServicePermission } from "@/features/services/access/ServiceAccessContext";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateBotIdentityQueries } from "@/features/services/identity/hooks/botIdentityQueryPolicy";
import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";
import { ServiceSettingsOverview } from "@/features/services/settings/components/ServiceSettingsOverview";
import { resolveWorkspaceProfile } from "@/features/services/workspace/profiles/workspaceProfiles";
import { ServiceInstallationSetup } from "@/features/services/settings/components/ServiceInstallationSetup";
import { ServiceAdvancedSettings } from "@/features/services/settings/components/ServiceAdvancedSettings";
import {
  settingsSections,
  type SettingsSection,
} from "@/features/services/settings/settingsNavigation";
import { useServiceConfiguration } from "@/features/services/configuration/hooks/useServiceConfiguration";
import { ServiceConfigurationSummary } from "@/features/services/configuration/components/ServiceConfigurationSummary";
import { ServiceDescriptionEditor } from "@/features/services/description/ServiceDescriptionEditor";
import { ServiceLinksSettings } from "@/features/services/presentation/ServiceLinksSettings";
import { useActiveServiceInstallJob } from "@/features/services/hooks/useActiveServiceInstallJob";
import { useOwnerInstallationReadiness } from "@/features/services/installation/hooks/useOwnerInstallationReadiness";
import { OwnerInstallationReadiness } from "@/features/services/installation/components/OwnerInstallationReadiness";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { ServiceNotificationSettings } from "@/features/notifications/components/ServiceNotificationSettings";

const GeneralServiceConfigurationPage = () => {
  const { id = "" } = useParams(),
    [params] = useSearchParams(),
    location = useLocation();
  const { t } = useTranslation(),
    client = useQueryClient();
  const canManage = useServicePermission("service:settings:update");
  const canSoftware = useServicePermission("service:software:view");
  const canNetwork = useServicePermission("service:network:view");
  const query = useServiceConfiguration(id),
    active = useActiveServiceInstallJob(canSoftware ? id : undefined),
    readiness = useOwnerInstallationReadiness(
      canSoftware && query.data && query.data.installStatus !== "INSTALLED"
        ? id
        : "",
    );
  const requested =
    location.hash === "#service-artwork"
      ? "appearance"
      : (params.get("tab") ?? "general");
  const section = (
    settingsSections.some((item) => item.id === requested)
      ? requested
      : "general"
  ) as SettingsSection;
  const data = query.data,
    installed = data?.installStatus === "INSTALLED";
  const refresh = async () => {
    await Promise.all([
      invalidateBotIdentityQueries(client, id).catch(() => {}),
      query.refetch(),
      ...(!installed ? [readiness.refetch()] : []),
      client.invalidateQueries({ queryKey: ["user-service"] }),
      client.invalidateQueries({ queryKey: ["user-services"] }),
    ]);
  };
  if (!data)
    return (
      <p role={query.isError ? "alert" : "status"}>
        {query.isError ? getApiErrorMessage(query.error) : t("common.loading")}
      </p>
    );
  return (
    <ServiceSettingsShell id={id} service={data} section={section}>
      {section === "general" && (
        <div className="space-y-5">
          <ServiceDescriptionEditor
            service={data}
            disabled={!canManage}
            onSaved={refresh}
          />
          {canNetwork && <ServiceLinksSettings id={id} />}
          <details className="rounded-2xl border border-border-subtle bg-surface p-4">
            <summary className="cursor-pointer font-semibold">
              {t("services.settings.allocation")}
            </summary>
            <div className="mt-4">
              <ServiceConfigurationSummary configuration={data} />
            </div>
          </details>
          {!installed && canSoftware && (
            <section className="space-y-4 rounded-2xl border border-primary/25 bg-surface p-5">
              <h2 className="text-lg font-semibold">
                {t("services.settings.setup")}
              </h2>
              {params.get("edit") === "setup" ? (
                <ServiceInstallationSetup
                  configuration={data}
                  disabled={!data.editable || !!active.data?.id}
                  onSaved={refresh}
                />
              ) : (
                <Link
                  to={`/services/${id}/configuration?edit=setup`}
                  className="inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  {t("services.settings.edit")}
                </Link>
              )}
              <OwnerInstallationReadiness
                serviceId={id}
                query={readiness}
                configurationPage
              />
            </section>
          )}
          <ServiceSettingsOverview
            id={id}
            minecraft={
              resolveWorkspaceProfile(data.category.key, data.egg?.key).id ===
              "minecraft"
            }
          />
        </div>
      )}
      {section === "advanced" && (
        <ServiceAdvancedSettings id={id} installed={!!installed} />
      )}
      {(section === "software" || section === "environment") && (
        <Link className="text-primary" to={`/services/${id}/${section}`}>
          {t(`services.settings.sections.${section}.title`)}
        </Link>
      )}
    </ServiceSettingsShell>
  );
};

export function ServiceConfigurationPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  if (params.get("tab") === "notifications")
    return (
      <ServiceSettingsShell id={id} section="notifications">
        <ServiceNotificationSettings key={id} serviceId={id} />
      </ServiceSettingsShell>
    );
  if (params.get("edit") === "setup") return <ServiceSoftwareSetup id={id} />;
  const tab =
    location.hash === "#service-artwork" ? "appearance" : params.get("tab");
  if (tab === "appearance" || tab === "network")
    return <ServiceModuleSettings id={id} section={tab} />;
  return <GeneralServiceConfigurationPage />;
}
