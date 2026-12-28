import type { AgentUpdateOperation } from "@shared/types";
import { useTranslation } from "react-i18next";
export function AgentUpdateHistory({
  operations,
}: {
  operations: AgentUpdateOperation[];
}) {
  const { t, i18n } = useTranslation();
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">
        {t("adminNodes.updates.history")}
      </h3>
      {!operations.length && (
        <p className="text-sm text-text-secondary">
          {t("adminNodes.updates.empty")}
        </p>
      )}
      {operations.map((op) => (
        <article
          key={op.id}
          className="rounded-lg border border-border-subtle bg-background/40 p-3"
        >
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="font-mono">
              {op.previousVersion} → {op.version}
            </span>
            <span
              className={
                op.status === "SUCCEEDED"
                  ? "text-status-success"
                  : ["FAILED", "UNKNOWN"].includes(op.status)
                    ? "text-status-danger"
                    : "text-primary"
              }
            >
              {t(`adminNodes.updates.status.${op.status}`)}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            {new Date(op.createdAt).toLocaleString(i18n.language)} ·{" "}
            {t(`adminNodes.updates.phases.${op.phase}`)}
          </p>
          <progress
            className="mt-2 h-1 w-full accent-primary"
            value={op.progress}
            max={100}
            aria-label={t("adminNodes.updates.progress")}
          />
          {op.errorCode && (
            <p className="mt-2 text-xs text-status-warning">
              {t(`adminNodes.updates.errors.${op.errorCode}`, {
                defaultValue: t("adminNodes.updates.errors.REQUEST_FAILED"),
              })}
            </p>
          )}
          {op.status === "UNKNOWN" && (
            <p className="mt-2 text-xs text-status-warning">
              {t("adminNodes.updates.unknownHelp")}
            </p>
          )}
          <details className="mt-2 text-xs text-text-secondary">
            <summary className="cursor-pointer">
              {t("adminNodes.updates.details")}
            </summary>
            <code className="mt-1 block break-all">{op.id}</code>
            <ol className="mt-2 space-y-1">
              {op.events.map((event, index) => (
                <li key={index}>
                  {new Date(event.at).toLocaleTimeString(i18n.language)} ·{" "}
                  {t(`adminNodes.updates.phases.${event.phase}`)} ·{" "}
                  {event.progress}%
                </li>
              ))}
            </ol>
          </details>
        </article>
      ))}
    </section>
  );
}
