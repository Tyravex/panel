import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ServiceProjectFilesEditor } from "../../files/ServiceProjectFilesEditor";
import { useServiceConfiguration } from "../../configuration/hooks/useServiceConfiguration";
import { workspaceError } from "../lib/workspaceError";

export function ServiceWorkspaceFiles({ serviceId }: { serviceId: string }) {
  const { t } = useTranslation();
  const configuration = useServiceConfiguration(serviceId);
  if (configuration.isPending)
    return <p role="status">{t("common.loading")}</p>;
  if (configuration.isError)
    return <p role="alert">{workspaceError(configuration.error, t)}</p>;
  const source = configuration.data.eggConfiguration?.sourceType ?? "FILES";
  if (source !== "FILES")
    return (
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
        <h2 className="text-lg font-semibold">
          {t("dashboard.workspace.tabs.files")}
        </h2>
        <p className="text-sm text-text-secondary">
          {t("services.workspace.files.externalSource")}
        </p>
        <Link
          className="inline-block text-primary"
          to={`/services/${serviceId}/configuration`}
        >
          {t("services.configuration.action")}
        </Link>
      </section>
    );
  return (
    <ServiceProjectFilesEditor
      serviceId={serviceId}
      onSaved={() => configuration.refetch()}
    />
  );
}
