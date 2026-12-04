import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  MinecraftConfigurationView,
  MinecraftToolsAvailability,
} from "@shared/types";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useMinecraftAction } from "../hooks/useMinecraftAction";
import { MinecraftActionFeedback } from "../components/MinecraftActionFeedback";
import { MinecraftToolNotice } from "../components/MinecraftToolNotice";
import { MinecraftOperationConfirm } from "../components/MinecraftOperationConfirm";
import { useServicePermission } from "../../../access/ServiceAccessContext";
type Diagnostics = {
  running: boolean;
  controlsEnabled: boolean;
  controlsConnected: boolean;
  world: string;
  portValid: boolean;
  eulaAccepted: boolean;
  recoveryRequired?: boolean;
  lastOperation?: {
    id: string;
    operation: string;
    status: string;
    backupId?: string;
  };
};
export function MinecraftDiagnostics({
  id,
  admin,
  availability,
  stopped,
}: {
  id: string;
  admin: boolean;
  availability: MinecraftToolsAvailability;
  stopped: boolean;
}) {
  const canReadConfiguration = useServicePermission(
    "service:minecraft:configuration:view",
  );
  const canConfigureControls =
    availability.canManage && (admin || canReadConfiguration);
  const { t } = useTranslation(),
    query = useMinecraftRead<Diagnostics>(id, "diagnostics", true, admin, true),
    config = useMinecraftRead<MinecraftConfigurationView>(
      id,
      "config",
      canConfigureControls,
      admin,
    ),
    action = useMinecraftAction(id, admin),
    [confirm, setConfirm] = useState(false);
  return (
    <div className="space-y-5">
      <MinecraftToolNotice readiness="offline" />
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            "running",
            "controlsEnabled",
            "controlsConnected",
            "portValid",
            "eulaAccepted",
          ] as const
        ).map((key) => (
          <div key={key} className="rounded-xl border border-border-subtle p-4">
            <p className="text-sm text-text-secondary">
              {t(`services.minecraftTools.checks.${key}`)}
            </p>
            <p
              className={`mt-2 font-semibold ${query.data?.[key] ? "text-emerald-300" : "text-amber-300"}`}
            >
              {query.data
                ? t(
                    query.data[key]
                      ? "services.minecraftTools.yes"
                      : "services.minecraftTools.no",
                  )
                : "—"}
            </p>
          </div>
        ))}
      </div>
      {canConfigureControls && (
        <>
          <p className="text-sm text-text-secondary">
            {t("services.minecraftTools.controlsHelp")}
          </p>
          <button
            className="mc-primary"
            disabled={
              !stopped ||
              !availability.canManage ||
              !config.data ||
              action.isPending
            }
            onClick={() => {
              if (config.data)
                action.mutate({
                  operation: "controls.save",
                  input: {
                    revision: config.data.revision,
                    enabled: !config.data.controlsEnabled,
                  },
                });
            }}
          >
            {t(
              config.data?.controlsEnabled
                ? "services.minecraftTools.disableControls"
                : "services.minecraftTools.enableControls",
            )}
          </button>
        </>
      )}
      {query.data?.lastOperation && (
        <section className="space-y-3 rounded-xl border border-border-subtle p-4">
          <h3 className="font-semibold">
            {t("services.minecraftTools.lastOperation")}
          </h3>
          <p className="text-sm">
            {t(
              `services.minecraftTools.operationLabels.${query.data.lastOperation.operation}`,
              { defaultValue: query.data.lastOperation.operation },
            )}{" "}
            ·{" "}
            {t(
              `services.minecraftTools.operationStatus.${query.data.lastOperation.status}`,
              { defaultValue: query.data.lastOperation.status },
            )}
          </p>
          <p className="break-all font-mono text-xs text-text-secondary">
            {query.data.lastOperation.id}
          </p>
          {query.data.lastOperation.backupId && (
            <p className="text-xs">
              {t("services.minecraftTools.backupId")}:{" "}
              {query.data.lastOperation.backupId}
            </p>
          )}
        </section>
      )}
      {query.data?.recoveryRequired && (
        <section className="space-y-3 rounded-xl border border-amber-400/30 p-4">
          <p className="text-sm text-amber-200">
            {t("services.minecraftTools.recoveryHelp")}
          </p>
          {availability.canManage && (
            <button
              className="mc-button"
              disabled={!availability.canManage || action.isPending}
              onClick={() => setConfirm(true)}
            >
              {t("services.minecraftTools.acknowledge")}
            </button>
          )}
        </section>
      )}
      <MinecraftActionFeedback
        error={action.error ?? query.error ?? config.error}
        success={action.isSuccess}
      />
      {confirm && (
        <MinecraftOperationConfirm
          title={t("services.minecraftTools.acknowledge")}
          description={t("services.minecraftTools.recoveryHelp")}
          serviceName={availability.serviceName}
          requireName
          busy={action.isPending}
          onCancel={() => setConfirm(false)}
          onConfirm={async (confirmation) => {
            try {
              await action.mutateAsync({
                operation: "recovery.acknowledge",
                input: { confirmation },
              });
              setConfirm(false);
            } catch {
              /* Rendered above. */
            }
          }}
        />
      )}
    </div>
  );
}
