import { useState } from "react";
import { CompiledGameProfilePicker } from "../../games/components/CompiledGameProfilePicker";
import { DedicatedGameConfiguration } from "../../games/components/DedicatedGameConfiguration";
import { ReviewedGameConfiguration } from "../../games/components/ReviewedGameConfiguration";
import { nativeArchiveRecipe, steamGameRecipe } from "@shared/types";
import { useTranslation } from "react-i18next";
import { MinecraftProxyConfigurationForm } from "../../minecraft/proxy/MinecraftProxyConfigurationForm";
import { MinecraftConfigurationForm } from "../../minecraft/MinecraftConfigurationForm";
import { ServiceSourceConfigurationForm } from "../../configuration/components/ServiceSourceConfigurationForm";
import { ServiceProjectFilesEditor } from "../../files/ServiceProjectFilesEditor";
import { OwnerServiceEnvironmentEditor } from "../../configuration/components/OwnerServiceEnvironmentEditor";
import { useServiceNetwork } from "@/features/node-network/hooks/useServiceNetwork";
import type { OwnerServiceConfiguration } from "../../configuration/api/serviceConfigurationApi";
import { useServicePermission } from "../../access/ServiceAccessContext";
import { ServicePermissionNotice } from "../../access/ServicePermissionNotice";
export function ServiceInstallationSetup({
  configuration,
  disabled,
  onSaved,
}: {
  configuration: OwnerServiceConfiguration;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [sourceEditing, setSourceEditing] = useState(false),
    [filesEditing, setFilesEditing] = useState(false),
    [environmentEditing, setEnvironmentEditing] = useState(false);
  const canNetwork = useServicePermission("service:network:view");
  const canFiles = useServicePermission("service:files:read");
  const canWriteFiles = useServicePermission("service:files:write");
  const canEnvironment = useServicePermission("service:environment:view");
  const { t } = useTranslation(),
    network = useServiceNetwork(configuration.id, false, canNetwork);
  if (
    ["hytale", "steamcmd", "native-archive"].includes(
      configuration.egg?.catalog?.install.mode ?? "",
    ) &&
    !canEnvironment
  )
    return <ServicePermissionNotice />;
  if (configuration.egg?.catalog?.install.mode === "minecraft-proxy")
    return (
      <MinecraftProxyConfigurationForm
        serviceId={configuration.id}
        disabled={disabled}
        onSaved={onSaved}
      />
    );
  if (configuration.egg?.catalog?.install.mode === "minecraft")
    return (
      <MinecraftConfigurationForm
        serviceId={configuration.id}
        networkManaged
        networkPort={network.data?.allocations.find((row) => row.primary)?.port}
        disabled={disabled}
        onSaved={async () => {
          await onSaved();
        }}
      />
    );
  if (
    (configuration.egg?.catalog?.install.mode === "hytale" ||
      configuration.egg?.catalog?.startup.mode === "7-days-to-die") &&
    canEnvironment
  )
    return (
      <DedicatedGameConfiguration
        key={configuration.id}
        serviceId={configuration.id}
        name={configuration.name}
        hytale={configuration.egg.catalog.install.mode === "hytale"}
        disabled={disabled}
        onSaved={onSaved}
      />
    );
  const nativeSteam =
    steamGameRecipe(configuration.egg?.key) ??
    nativeArchiveRecipe(configuration.egg?.key);
  if (nativeSteam && canEnvironment)
    return (
      <div className="space-y-4">
        <CompiledGameProfilePicker
          key={configuration.updatedAt}
          configuration={configuration}
          disabled={disabled}
          onSaved={onSaved}
        />
        <ReviewedGameConfiguration
          serviceId={configuration.id}
          recipe={nativeSteam}
          disabled={disabled}
          onSaved={onSaved}
        />
      </div>
    );
  if (configuration.egg?.catalog?.install.mode === "steamcmd" && canEnvironment)
    return (
      <OwnerServiceEnvironmentEditor
        serviceId={configuration.id}
        disabled={disabled}
        onSaved={onSaved}
      />
    );
  const files =
    (configuration.eggConfiguration?.sourceType ??
      (configuration.eggConfiguration?.projectRepositoryUrl
        ? "GIT"
        : "FILES")) === "FILES";
  return (
    <div className="space-y-5">
      <p className="text-sm text-text-secondary">
        {t("services.settings.setupHelp")}
      </p>
      <ServiceSourceConfigurationForm
        configuration={configuration}
        disabled={disabled || filesEditing || environmentEditing}
        onEditingChange={setSourceEditing}
        onSaved={async () => {
          await onSaved();
        }}
      />
      {files && canFiles && (
        <ServiceProjectFilesEditor
          serviceId={configuration.id}
          disabled={
            disabled || !canWriteFiles || sourceEditing || environmentEditing
          }
          onEditingChange={setFilesEditing}
          onSaved={async () => {
            await onSaved();
          }}
        />
      )}
      {canEnvironment && (
        <OwnerServiceEnvironmentEditor
          key={`${configuration.egg?.id}:${configuration.eggConfiguration?.profileId}`}
          serviceId={configuration.id}
          disabled={disabled || sourceEditing || filesEditing}
          onEditingChange={setEnvironmentEditing}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
