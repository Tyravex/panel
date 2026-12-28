import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AgentUpdateInventoryRow } from "@shared/types";
import { agentUpdatePath } from "../config/navigation";
export function AgentInventoryRow({ row }: { row: AgentUpdateInventoryRow }) {
  const { t } = useTranslation();
  const active =
    row.operation &&
    ["PENDING", "RUNNING", "UNKNOWN"].includes(row.operation.status);
  return (
    <article className="grid items-center gap-3 border-b border-border-subtle p-4 last:border-b-0 md:grid-cols-[minmax(160px,1.2fr)_1fr_1.2fr_auto]">
      <div className="min-w-0">
        <Link
          to={agentUpdatePath(row.id)}
          className="break-words text-sm font-semibold text-primary"
        >
          {row.name}
        </Link>
        <p className="mt-1 break-all font-mono text-[11px] text-text-secondary">
          {row.id}
        </p>
        <p
          className={`mt-1 text-xs ${row.connected ? "text-status-success" : "text-status-warning"}`}
        >
          {t(
            row.connected
              ? "adminNodes.agent.connected"
              : "adminNodes.agent.disconnected",
          )}
        </p>
      </div>
      <div className="text-xs">
        <p className="text-text-secondary">{t("adminNodes.updates.current")}</p>
        <p className="mt-1 font-mono">
          {row.currentVersion ?? t("adminNodes.updates.unknown")}
        </p>
        <p className="mt-2 text-text-secondary">
          {t("adminNodes.updates.latest")}
        </p>
        <p className="mt-1 font-mono">
          {row.latestVersion ?? t("adminNodes.updates.unknown")}
        </p>
      </div>
      <div className="space-y-2 text-xs">
        <p
          className={
            row.workerConnected ? "text-status-success" : "text-status-warning"
          }
        >
          {t(
            row.workerConnected
              ? "adminNodes.updates.workerOnline"
              : "adminNodes.updates.workerOffline",
          )}
        </p>
        <p className="text-text-secondary">
          {t(
            row.channel === "testing"
              ? "adminNodes.updates.testing"
              : "adminNodes.updates.stable",
          )}
        </p>
        {active ? (
          <p
            className={
              row.operation!.status === "UNKNOWN"
                ? "text-status-warning"
                : "text-primary"
            }
          >
            {t(`adminNodes.updates.status.${row.operation!.status}`)} ·{" "}
            {t(`adminNodes.updates.phases.${row.operation!.phase}`)}
          </p>
        ) : row.updateAvailable ? (
          <p className="text-primary">{t("adminNodes.updates.available")}</p>
        ) : null}
      </div>
      <Link
        to={agentUpdatePath(row.id)}
        className="inline-flex justify-center rounded-lg border border-border-subtle px-3 py-2 text-xs text-primary"
      >
        {t("adminNodes.updates.inventory.details")}
      </Link>
    </article>
  );
}
