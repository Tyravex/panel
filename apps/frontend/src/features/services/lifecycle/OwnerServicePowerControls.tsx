import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ServicePowerButtons } from "./components/ServicePowerButtons";
import { servicePowerState } from "./lib/servicePowerState";
import { useOwnerInstallationReadiness } from "../installation/hooks/useOwnerInstallationReadiness";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import {
  reconcileServicePower,
  requestServicePower,
  type ActiveServiceInstallJob,
  type ServicePowerAction,
} from "../api/services.api";

export const OwnerServicePowerControls = ({
  serviceId,
  activeJob,
  blocked,
  onQueued,
  compact = false,
  inline = false,
  runtimeRunning,
  onOperationFinished,
  permissions,
}: {
  serviceId: string;
  activeJob: ActiveServiceInstallJob | null | undefined;
  blocked: boolean;
  onQueued: () => Promise<unknown>;
  compact?: boolean;
  inline?: boolean;
  runtimeRunning?: boolean;
  onOperationFinished?: () => Promise<unknown>;
  permissions?: readonly string[];
}) => {
  const readiness = useOwnerInstallationReadiness(serviceId);
  const { refetch: recheckReadiness } = readiness;
  const previousOperation = useRef({ serviceId, id: activeJob?.id });
  useEffect(() => {
    const previous = previousOperation.current;
    previousOperation.current = { serviceId, id: activeJob?.id };
    if (previous.serviceId === serviceId && previous.id && !activeJob?.id) {
      void recheckReadiness();
      void onOperationFinished?.();
    }
  }, [serviceId, activeJob?.id, recheckReadiness, onOperationFinished]);
  const startBlocked =
    readiness.isPending ||
    readiness.isError ||
    readiness.data?.startReady !== true;
  const canKill = readiness.data?.canKill === true;
  const allowed = (action: ServicePowerAction) =>
    !permissions ||
    permissions.includes(
      `service:power:${action === "KILL" ? "stop" : action.toLowerCase()}`,
    );
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [queued, setQueued] = useState(false);
  const [confirmKill, setConfirmKill] = useState(false);
  const state = servicePowerState(runtimeRunning, activeJob);
  const isDisabled = (action: ServicePowerAction) =>
    !allowed(action) ||
    busy ||
    blocked ||
    !!activeJob ||
    (action === "START" && runtimeRunning === true) ||
    ((action === "STOP" || action === "RESTART" || action === "KILL") &&
      runtimeRunning === false) ||
    ((action === "START" || action === "RESTART") && startBlocked) ||
    (action === "KILL" && !canKill);
  const run = async (action: ServicePowerAction) => {
    if (isDisabled(action)) return;
    setBusy(true);
    setError("");
    setQueued(false);
    try {
      await requestServicePower(serviceId, action);
      setQueued(true);
      await onQueued();
    } catch (reason) {
      setError(workspaceError(reason, t));
    } finally {
      setBusy(false);
    }
  };
  const feedback = (
    <>
      {readiness.isPending && <p role="status">{t("common.loading")}</p>}
      {readiness.isError && (
        <p role="alert">{workspaceError(readiness.error, t)}</p>
      )}
      {!!readiness.data?.startBlockers?.length && (
        <ul className="space-y-1 text-xs text-amber-300">
          {readiness.data.startBlockers.map((code) => (
            <li key={code}>
              {t(`adminServices.installationBlockers.${code}`)}
            </li>
          ))}
        </ul>
      )}
      {!inline && activeJob && (
        <p role="status">
          {t("services.power.active")}:{" "}
          {t(`services.jobs.types.${activeJob.type}`, {
            defaultValue: activeJob.type,
          })}{" "}
          /{" "}
          {t(`services.jobs.statuses.${activeJob.status}`, {
            defaultValue: activeJob.status,
          })}
        </p>
      )}
      {!inline && queued && !activeJob && (
        <p role="status">{t("services.power.queued")}</p>
      )}
      <button
        type="button"
        className="text-primary"
        disabled={readiness.isFetching}
        onClick={() => void readiness.refetch()}
      >
        {t("common.refresh")}
      </button>
    </>
  );
  const buttons = (
    <ServicePowerButtons
      allowed={allowed}
      state={state}
      inline={inline}
      forceStop
      canKill={canKill}
      isDisabled={isDisabled}
      onAction={(action) =>
        action === "KILL" ? setConfirmKill(true) : void run(action)
      }
    />
  );
  return (
    <section
      aria-label={t("services.power.title")}
      className={
        inline
          ? "min-w-0 space-y-2 text-xs"
          : `space-y-4 rounded-2xl border border-border-subtle bg-surface ${compact ? "p-4" : "p-6"}`
      }
    >
      {!inline && (
        <h3 className="text-lg font-semibold">{t("services.power.title")}</h3>
      )}
      {!compact && !inline && (
        <>
          <p className="text-sm text-text-secondary">
            {t("services.power.description")}
          </p>
          <p className="text-sm text-text-secondary">
            {t("services.sources.installEmpty")}
          </p>
          <Link
            className="block text-primary"
            to={`/services/${serviceId}/configuration`}
          >
            {t("services.configuration.action")}
          </Link>
        </>
      )}
      {inline ? (
        <>
          {buttons}
          {(readiness.isError ||
            !!readiness.data?.startBlockers?.length ||
            readiness.isPending) && (
            <details
              className="max-w-xl text-text-secondary lg:text-right"
              open
            >
              <summary className="cursor-pointer">
                {t("services.power.details")}
              </summary>
              <div className="mt-2 space-y-2">{feedback}</div>
            </details>
          )}
        </>
      ) : (
        <>
          {feedback}
          {buttons}
        </>
      )}
      {error && (
        <p role="alert" className="max-w-xl text-sm text-rose-300">
          {error}
        </p>
      )}
      {activeJob?.outcomeUnknown && (
        <div
          role="status"
          className="max-w-xl space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200"
        >
          <p>{t("services.power.unknown")}</p>
          {activeJob.canReconcile && (
            <button
              type="button"
              className="rounded-lg border border-amber-400/40 px-3 py-2 font-medium disabled:opacity-40"
              disabled={busy || blocked}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await reconcileServicePower(serviceId);
                  await onQueued();
                  await readiness.refetch();
                } catch (reason) {
                  setError(workspaceError(reason, t));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("services.power.reconcile")}
            </button>
          )}
        </div>
      )}
      {inline && activeJob && (
        <p role="status" className="text-text-secondary lg:text-right">
          {t("services.power.active")}:{" "}
          {t(`services.jobs.types.${activeJob.type}`, {
            defaultValue: activeJob.type,
          })}{" "}
          /{" "}
          {t(`services.jobs.statuses.${activeJob.status}`, {
            defaultValue: activeJob.status,
          })}
        </p>
      )}
      {inline && queued && !activeJob && (
        <p role="status" className="text-text-secondary lg:text-right">
          {t("services.power.queued")}
        </p>
      )}
      <ConfirmDialog
        open={confirmKill}
        destructive
        title={t("services.power.killConfirmTitle")}
        description={t("services.power.killConfirmDescription")}
        confirmLabel={t("services.power.killConfirm")}
        busy={busy}
        onCancel={() => setConfirmKill(false)}
        onConfirm={() => {
          setConfirmKill(false);
          void run("KILL");
        }}
      />
    </section>
  );
};
