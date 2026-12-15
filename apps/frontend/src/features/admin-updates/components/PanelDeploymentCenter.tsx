import {
  Check,
  Circle,
  LoaderCircle,
  ShieldCheck,
  Terminal,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  PANEL_UPDATE_STAGES,
  type PanelUpdateInstallation,
} from "@shared/types";
import {
  currentStage,
  deploymentPhase,
  stageProgress,
} from "../model/deployment-state";

export function PanelDeploymentCenter({
  row,
  reconnecting = false,
  compact = false,
}: {
  row: PanelUpdateInstallation;
  reconnecting?: boolean;
  compact?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const phase = deploymentPhase(row, reconnecting),
    progress = stageProgress(row);
  const completed = row.completedStages ?? [];
  const success = phase === "COMPLETED",
    failed = phase === "FAILED";
  const recovery = [
    "ROLLING_BACK",
    "ROLLED_BACK",
    "RECOVERY_REQUIRED",
  ].includes(phase);
  const color = success
    ? "text-emerald-400"
    : failed
      ? "text-rose-400"
      : recovery
        ? "text-amber-300"
        : "text-primary";
  return (
    <article
      className="min-w-0 space-y-6 rounded-2xl border border-primary/30 bg-background/60 p-4 sm:p-6"
      aria-label={t("panelUpdates.deployment.title")}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <h3 className="font-semibold">{t("panelUpdates.deployment.title")}</h3>
        <span className="rounded-full border border-border-subtle px-2 py-1 text-xs text-text-secondary">
          {t(
            row.version.includes("-")
              ? "panelUpdates.channels.testing"
              : "panelUpdates.channels.stable",
          )}
        </span>
      </header>
      {!compact && (
        <div className="space-y-3 text-center" role="status" aria-live="polite">
          <div className={`relative mx-auto h-28 w-28 ${color}`}>
            <svg
              viewBox="0 0 120 120"
              className="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                opacity=".15"
              />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="326.73"
                strokeDashoffset={326.73 * (1 - progress / 100)}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold">
              {success ? <Check size={42} /> : `${progress}%`}
            </span>
          </div>
          <h4 className="text-xl font-semibold">
            {t(`panelUpdates.deployment.phases.${phase}`, {
              defaultValue: t("panelUpdates.deployment.phases.INSTALLING"),
            })}
          </h4>
          <p className="break-words font-mono text-sm text-text-secondary">
            {row.previousVersion ? `${row.previousVersion} → ` : ""}
            {row.version}
          </p>
          <p className="text-xs text-text-secondary">
            {t("panelUpdates.deployment.realProgress")}
          </p>
        </div>
      )}
      <section className="space-y-3 rounded-xl border border-border-subtle p-3 sm:p-4">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <strong>{t("panelUpdates.deployment.pipeline")}</strong>
          <span className="text-text-secondary">
            {t("panelUpdates.deployment.count", {
              count: success ? 7 : completed.length,
              total: 7,
            })}
          </span>
        </div>
        <ol className="space-y-3">
          {PANEL_UPDATE_STAGES.map((stage) => {
            const done = success || completed.includes(stage),
              running =
                !done &&
                !success &&
                !failed &&
                !recovery &&
                stage === currentStage(row);
            return (
              <li key={stage} className="flex items-start gap-3 text-sm">
                <span
                  className={`mt-0.5 shrink-0 ${done ? "text-emerald-400" : running ? "text-primary" : "text-text-secondary"}`}
                >
                  {done ? (
                    <Check size={18} />
                  ) : running ? (
                    <LoaderCircle
                      size={18}
                      className="animate-spin motion-reduce:animate-none"
                    />
                  ) : (
                    <Circle size={18} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <span>{t(`panelUpdates.deployment.stages.${stage}`)}</span>
                  {stage === "migrate" && row.pendingMigrations === 0 && (
                    <p className="text-xs text-text-secondary">
                      {t("panelUpdates.deployment.noMigrations")}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 text-xs ${done ? "text-emerald-400" : "text-text-secondary"}`}
                >
                  {t(
                    `panelUpdates.deployment.${done ? "done" : running ? "running" : "pending"}`,
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <div
        className={`flex gap-3 rounded-xl border border-current/20 p-3 text-sm ${color}`}
      >
        <span className="mt-0.5 shrink-0">
          {success ? (
            <ShieldCheck size={18} />
          ) : reconnecting ? (
            <WifiOff size={18} />
          ) : failed || recovery ? (
            <TriangleAlert size={18} />
          ) : (
            <LoaderCircle
              size={18}
              className="animate-spin motion-reduce:animate-none"
            />
          )}
        </span>
        <p>
          {t(
            `panelUpdates.deployment.${success ? "verified" : phase === "RECONNECTING" ? "reconnecting" : recovery ? "recovery" : failed ? "failed" : "independent"}`,
          )}
        </p>
      </div>
      {row.error && (
        <p
          role="alert"
          className={
            failed ? "text-sm text-rose-400" : "text-sm text-amber-300"
          }
        >
          {t(`panelUpdates.installErrors.${row.error}`, {
            defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
          })}
        </p>
      )}
      <details className="rounded-xl border border-border-subtle p-3">
        <summary className="cursor-pointer text-sm">
          <Terminal size={14} className="mr-2 inline" />
          {t("panelUpdates.deployment.logs")}
        </summary>
        <p className="my-2 text-xs text-text-secondary">
          {t("panelUpdates.deployment.safeLogs")}
        </p>
        <ol
          aria-label={t("panelUpdates.deployment.logs")}
          className="max-h-64 space-y-2 overflow-auto rounded-lg bg-background p-3 font-mono text-xs"
        >
          {(row.events ?? []).map((event, index) => (
            <li
              key={`${event.at}-${index}`}
              className="flex flex-wrap gap-x-3 gap-y-1"
            >
              <time
                className="text-text-secondary"
                dateTime={new Date(event.at).toISOString()}
              >
                {new Date(event.at).toLocaleTimeString(i18n.resolvedLanguage)}
              </time>
              <span
                className={
                  event.level === "error"
                    ? "text-rose-400"
                    : event.level === "warning"
                      ? "text-amber-300"
                      : event.level === "success"
                        ? "text-emerald-400"
                        : "text-primary"
                }
              >
                {t(`panelUpdates.deployment.levels.${event.level}`)}
              </span>
              <span>
                {t(`panelUpdates.installer.phases.${event.phase}`, {
                  defaultValue: event.phase,
                })}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 break-all text-xs text-text-secondary">
          {t("panelUpdates.deployment.operation")}: <code>{row.id}</code>
        </p>
        {row.verifiedCommit && (
          <p className="mt-1 break-all text-xs text-text-secondary">
            Commit: <code>{row.verifiedCommit}</code>
          </p>
        )}
      </details>
      {success && !compact && (
        <Link
          to="/admin"
          className="block rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-white"
        >
          {t("panelUpdates.deployment.openPanel")}
        </Link>
      )}
    </article>
  );
}
