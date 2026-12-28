import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAgentUpdates } from "./hooks/useAgentUpdates";
import { AgentUpdatePlanDialog } from "./components/AgentUpdatePlanDialog";
import { AgentUpdateHistory } from "./components/AgentUpdateHistory";
export function AgentUpdates({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const state = useAgentUpdates(nodeId);
  const data = state.query.data;
  const button =
    "inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
  return (
    <section className="space-y-4 border-t border-border-subtle pt-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <Download size={17} />
          {t("adminNodes.updates.title")}
        </h3>
        {state.canManage && (
          <button
            type="button"
            className={button}
            disabled={state.busy || state.query.isFetching}
            onClick={() => void state.check()}
          >
            <RefreshCw size={14} />
            {t("adminNodes.updates.check")}
          </button>
        )}
      </header>
      {state.query.isPending && <p role="status">{t("common.loading")}</p>}
      {(state.query.isError || state.error) && (
        <p
          role="alert"
          className="rounded-lg border border-status-danger/30 p-3 text-sm text-status-danger"
        >
          {t(`adminNodes.updates.errors.${state.error || "REQUEST_FAILED"}`, {
            defaultValue: t("adminNodes.updates.errors.REQUEST_FAILED"),
          })}
        </p>
      )}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["current", data.currentVersion],
              ["latest", data.latest?.version],
              ["platform", data.platform],
            ].map(([key, value]) => (
              <div
                key={key}
                className="rounded-lg border border-border-subtle bg-background/40 p-3"
              >
                <p className="text-xs text-text-secondary">
                  {t(`adminNodes.updates.${key}`)}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {value ?? t("adminNodes.updates.unknown")}
                </p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <span
              className={
                data.workerConnected
                  ? "text-status-success"
                  : "text-status-warning"
              }
            >
              {t(
                data.workerConnected
                  ? "adminNodes.updates.workerOnline"
                  : "adminNodes.updates.workerOffline",
              )}
            </span>
            {data.updateAvailable && (
              <span className="text-primary">
                {t("adminNodes.updates.available")}
              </span>
            )}
            {data.error && (
              <span className="text-status-warning">
                {t("adminNodes.updates.releaseError")}
              </span>
            )}
          </div>
          <div className="grid gap-3 rounded-lg border border-border-subtle p-3 text-sm sm:grid-cols-3">
            <label>
              {t("adminNodes.updates.channel")}
              <select
                className="mt-1 w-full rounded-lg border border-border-subtle bg-background px-2 py-2"
                disabled={!state.canManage || state.busy}
                value={data.channel}
                onChange={(e) =>
                  void state.configure({
                    channel: e.target.value as "stable" | "testing",
                    automaticChecks: data.automaticChecks,
                    notifyUpdates: data.notifyUpdates,
                  })
                }
              >
                <option value="stable">{t("adminNodes.updates.stable")}</option>
                <option value="testing">
                  {t("adminNodes.updates.testing")}
                </option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!state.canManage || state.busy}
                checked={data.automaticChecks}
                onChange={(e) =>
                  void state.configure({
                    channel: data.channel,
                    automaticChecks: e.target.checked,
                    notifyUpdates: data.notifyUpdates,
                  })
                }
              />
              {t("adminNodes.updates.autoCheck")}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!state.canManage || state.busy}
                checked={data.notifyUpdates}
                onChange={(e) =>
                  void state.configure({
                    channel: data.channel,
                    automaticChecks: data.automaticChecks,
                    notifyUpdates: e.target.checked,
                  })
                }
              />
              {t("adminNodes.updates.notifications")}
            </label>
          </div>
          <p className="flex items-start gap-2 text-xs text-text-secondary">
            <ShieldCheck size={16} className="shrink-0" />
            {t("adminNodes.updates.manualOnly")}
          </p>
          <div className="rounded-lg border border-border-subtle p-3 text-xs text-text-secondary">
            <p className="font-semibold text-text-primary">
              {t("adminNodes.updates.compatibility")}
            </p>
            <p className="mt-1">{t("adminNodes.updates.compatibilityHelp")}</p>
          </div>
          {!data.workerConnected && (
            <details className="rounded-lg border border-border-subtle p-3 text-xs text-text-secondary">
              <summary className="cursor-pointer font-semibold">
                {t("adminNodes.updates.activation")}
              </summary>
              <p className="mt-2">{t("adminNodes.updates.activationHelp")}</p>
              <a
                className="mt-2 inline-block text-primary"
                href="https://github.com/Tyravex/agent/blob/main/docs/agent-updates.md"
                target="_blank"
                rel="noreferrer"
              >
                {t("adminNodes.updates.documentation")}
              </a>
            </details>
          )}
          {data.latest && (
            <details className="rounded-lg border border-border-subtle p-3 text-sm">
              <summary className="cursor-pointer">
                {t("adminNodes.updates.releaseNotes")}
              </summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-xs text-text-secondary">
                {data.latest.notes}
              </p>
              <a
                href={data.latest.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-primary"
              >
                {t("adminNodes.updates.release")}
              </a>
            </details>
          )}
          {state.canInstall && (
            <button
              type="button"
              className={`${button} bg-primary/10 text-primary`}
              disabled={
                state.busy ||
                !data.updateAvailable ||
                !data.latest?.signedPackage ||
                !data.workerConnected ||
                !data.connected ||
                data.operations.some((op) =>
                  ["PENDING", "RUNNING", "UNKNOWN"].includes(op.status),
                )
              }
              onClick={() => void state.prepare()}
            >
              {t("adminNodes.updates.plan")}
            </button>
          )}
          {data.updateAvailable && !data.latest?.signedPackage && (
            <p className="text-xs text-status-warning">
              {t("adminNodes.updates.packageMissing")}
            </p>
          )}
          <AgentUpdateHistory operations={data.operations} />
        </>
      )}
      {state.plan && (
        <AgentUpdatePlanDialog
          key={state.plan.token}
          plan={state.plan}
          password={state.password}
          onPassword={state.setPassword}
          busy={state.busy}
          error={state.error}
          onClose={state.closePlan}
          onInstall={() => void state.install()}
        />
      )}
    </section>
  );
}
