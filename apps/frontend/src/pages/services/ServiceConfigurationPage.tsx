import { ServiceProjectFilesEditor } from "@/features/services/files/ServiceProjectFilesEditor";
import { MinecraftConfigurationForm } from "@/features/services/minecraft/MinecraftConfigurationForm";
import { ServiceArtworkPicker } from "@/features/artwork/ServiceArtworkPicker";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { getApiErrorMessage } from "@/shared/lib/getApiErrorMessage";
import { useActiveServiceInstallJob } from "@/features/services/hooks/useActiveServiceInstallJob";
import { useOwnerInstallationReadiness } from "@/features/services/installation/hooks/useOwnerInstallationReadiness";
import { OwnerInstallationReadiness } from "@/features/services/installation/components/OwnerInstallationReadiness";
import { useServiceConfiguration } from "@/features/services/configuration/hooks/useServiceConfiguration";
import { ServiceConfigurationSummary } from "@/features/services/configuration/components/ServiceConfigurationSummary";
import { ServiceSourceConfigurationForm } from "@/features/services/configuration/components/ServiceSourceConfigurationForm";
import { OwnerServiceEnvironmentEditor } from "@/features/services/configuration/components/OwnerServiceEnvironmentEditor";
import { ServiceDescriptionEditor } from "@/features/services/description/ServiceDescriptionEditor";
import { useServiceNetwork } from "@/features/node-network/hooks/useServiceNetwork";
import { ServiceNetworkInfo } from "@/features/node-network/ServiceNetworkInfo";

export const ServiceConfigurationPage = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const client = useQueryClient();
  const query = useServiceConfiguration(id);
  const network = useServiceNetwork(id ?? "");
  const readiness = useOwnerInstallationReadiness(id ?? "");
  const active = useActiveServiceInstallJob(id);
  const guard = useUnsavedChanges(false);
  const [revision, setRevision] = useState(0);
  const [filesEditing, setFilesEditing] = useState(false);
  const [sourceEditing, setSourceEditing] = useState(false);
  const [environmentEditing, setEnvironmentEditing] = useState(false);
  const [networkEditing, setNetworkEditing] = useState(false);
  const [descriptionEditing, setDescriptionEditing] = useState(false);
  const disabled = !!active.data || active.isPending || active.isError;
  const refresh = async () => {
    await Promise.all([
      query.refetch(),
      readiness.refetch(),
      client.invalidateQueries({ queryKey: ["user-service"] }),
    ]);
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="text-primary" to={`/services/${id}`}>
          {t("services.configuration.back")}
        </Link>
        <button
          type="button"
          disabled={query.isFetching}
          className="rounded-xl border border-border-subtle px-4 py-2"
          onClick={() =>
            guard.requestAction(() => {
              void refresh().then(() => setRevision((value) => value + 1));
            })
          }
        >
          {t("common.refresh")}
        </button>
      </div>
      <h1 className="text-3xl font-bold">
        {t("services.configuration.title")}
      </h1>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && <p role="alert">{getApiErrorMessage(query.error)}</p>}
      {query.data && (
        <div key={`${id}-${revision}`} className="space-y-6">
          <ServiceConfigurationSummary configuration={query.data} />
          <ServiceDescriptionEditor
            service={query.data}
            disabled={
              networkEditing ||
              sourceEditing ||
              filesEditing ||
              environmentEditing
            }
            onEditingChange={setDescriptionEditing}
            onSaved={async (result) => {
              client.setQueryData(query.queryKey, {
                ...query.data,
                description: result.description,
                updatedAt: result.updatedAt,
              });
              await Promise.all([
                refresh(),
                client.invalidateQueries({ queryKey: ["user-services"] }),
              ]);
            }}
          />
          <ServiceArtworkPicker serviceId={query.data.id} />
          <ServiceNetworkInfo
            serviceId={query.data.id}
            disabled={
              disabled ||
              sourceEditing ||
              filesEditing ||
              environmentEditing ||
              descriptionEditing
            }
            onSaved={refresh}
            onEditingChange={setNetworkEditing}
          />
          {query.data.egg?.catalog?.install.mode === "minecraft" ? (
            <MinecraftConfigurationForm
              key={query.data.updatedAt}
              networkManaged
              networkPort={
                network.data?.allocations.find((row) => row.primary)?.port
              }
              disabled={disabled || networkEditing || descriptionEditing}
              serviceId={query.data.id}
              onSaved={refresh}
            />
          ) : query.data.egg?.catalog?.install.mode === "steamcmd" ? (
            <>
              <p className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
                {t("services.steam.configurationHelp")}
              </p>
              <OwnerServiceEnvironmentEditor
                serviceId={query.data.id}
                disabled={disabled || networkEditing || descriptionEditing}
                onSaved={refresh}
              />
            </>
          ) : (
            <>
              <ServiceSourceConfigurationForm
                configuration={query.data}
                disabled={
                  disabled ||
                  networkEditing ||
                  environmentEditing ||
                  filesEditing ||
                  descriptionEditing
                }
                onEditingChange={setSourceEditing}
                onSaved={async (result) => {
                  client.setQueryData(query.queryKey, result);
                  await refresh();
                }}
              />
              {(query.data.eggConfiguration?.sourceType ??
                (query.data.eggConfiguration?.projectRepositoryUrl
                  ? "GIT"
                  : "FILES")) === "FILES" && (
                <ServiceProjectFilesEditor
                  serviceId={query.data.id}
                  disabled={
                    disabled ||
                    networkEditing ||
                    sourceEditing ||
                    environmentEditing ||
                    descriptionEditing
                  }
                  onEditingChange={setFilesEditing}
                  onSaved={refresh}
                />
              )}
              <OwnerServiceEnvironmentEditor
                key={`${query.data.egg?.id}-${query.data.eggConfiguration?.profileId}`}
                serviceId={query.data.id}
                disabled={
                  disabled ||
                  networkEditing ||
                  sourceEditing ||
                  filesEditing ||
                  descriptionEditing
                }
                onEditingChange={setEnvironmentEditing}
                onSaved={refresh}
              />
            </>
          )}
          <OwnerInstallationReadiness
            serviceId={query.data.id}
            query={readiness}
            configurationPage
          />
        </div>
      )}
    </div>
  );
};
