import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useContext } from "react";
import { ServiceSettingsShell } from "./ServiceSettingsShell";
import {
  ServiceAccessContext,
  useServicePermission,
} from "../access/ServiceAccessContext";
import { ServiceArtworkPicker } from "@/features/artwork/ServiceArtworkPicker";
import { BotIdentitySettings } from "../identity/BotIdentitySettings";
import { ServiceNetworkInfo } from "@/features/node-network/ServiceNetworkInfo";
import { ServiceInstallationSetup } from "./components/ServiceInstallationSetup";
import { useServiceConfiguration } from "../configuration/hooks/useServiceConfiguration";
import { useOwnerInstallationReadiness } from "../installation/hooks/useOwnerInstallationReadiness";
import { OwnerInstallationReadiness } from "../installation/components/OwnerInstallationReadiness";

export function ServiceModuleSettings({
  id,
  section,
}: {
  id: string;
  section: "appearance" | "network";
}) {
  const service = useContext(ServiceAccessContext);
  return (
    <ServiceSettingsShell id={id} section={section}>
      {section === "appearance" ? (
        <div className="space-y-5">
          <ServiceArtworkPicker serviceId={id} />
          {service?.installStatus === "INSTALLED" &&
            ["discord_bot", "telegram_bot"].includes(
              service.category?.key ?? "",
            ) && <BotIdentitySettings id={id} />}
        </div>
      ) : (
        <ServiceNetworkInfo serviceId={id} />
      )}
    </ServiceSettingsShell>
  );
}

export function ServiceSoftwareSetup({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useServiceConfiguration(id, "software");
  const canManage = useServicePermission("service:software:manage");
  const readiness = useOwnerInstallationReadiness(
    query.data && query.data.installStatus !== "INSTALLED" ? id : "",
  );
  return (
    <ServiceSettingsShell id={id} section="software">
      {query.isError ? (
        <p role="alert">{t("common.error")}</p>
      ) : !query.data ? (
        <p role="status">{t("common.loading")}</p>
      ) : (
        <ServiceInstallationSetup
          configuration={query.data}
          disabled={!canManage || !query.data.editable}
          onSaved={async () => {
            await query.refetch();
          }}
        />
      )}
      <Link to={`/services/${id}/software`} className="text-primary">
        {t("services.software.title")}
      </Link>
      {query.data && query.data.installStatus !== "INSTALLED" && (
        <OwnerInstallationReadiness
          serviceId={id}
          query={readiness}
          configurationPage
        />
      )}
    </ServiceSettingsShell>
  );
}
