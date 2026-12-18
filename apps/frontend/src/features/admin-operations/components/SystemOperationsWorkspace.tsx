import { Activity, Settings2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  operationKinds,
  readOperationFilters,
  type OperationsView,
} from "../model/operationFilters";
import { useOperationHistory } from "../hooks/useOperationHistory";
import { useOperationReadiness } from "../hooks/useOperationReadiness";
import { useSystemOperationActions } from "../hooks/useSystemOperationActions";
import { OperationActionDialog } from "./OperationActionDialog";
import { BackupOperationsCard } from "./BackupOperationsCard";
import { MailOperationsCard } from "./MailOperationsCard";
import { OperationHistoryPanel } from "./OperationHistoryPanel";

export function SystemOperationsWorkspace({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  const { t } = useTranslation(),
    label = (key: string, values?: Record<string, unknown>) =>
      t(`adminSettings.workspace.operations.${key}`, values);
  const [search, setSearch] = useSearchParams();
  const { view, query } = readOperationFilters(search);
  const kinds = operationKinds(permissions);
  const selectedAllowed = query.kind === "all" || kinds.includes(query.kind!);
  const history = useOperationHistory(
    query,
    sessionKey,
    kinds.length > 0 && selectedAllowed,
  );
  const readiness = useOperationReadiness(sessionKey, permissions, view);
  const actions = useSystemOperationActions(sessionKey);
  const setFilter = (field: "kind" | "status" | "page", value: string) => {
    setSearch((previous) => {
      const next = new URLSearchParams(previous);
      next.set(field, value);
      if (field !== "page") next.delete("page");
      return next;
    });
  };
  const setView = (nextView: OperationsView) =>
    setSearch((previous) => {
      const next = new URLSearchParams(previous);
      next.set("view", nextView);
      next.delete("page");
      next.set(
        "kind",
        nextView === "backups"
          ? "PANEL_BACKUP"
          : nextView === "mail"
            ? "MAIL_TEST"
            : "all",
      );
      return next;
    });
  const tabs: { value: OperationsView; visible: boolean }[] = [
    { value: "history", visible: true },
    { value: "backups", visible: permissions.includes("backup:read") },
    { value: "mail", visible: permissions.includes("mail:read") },
  ];
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Activity size={24} className="text-primary" />
            {label("title")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {label("description")}
          </p>
        </div>
        {permissions.includes("system:read") && (
          <Link
            to="/admin/settings/backups"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-sm"
          >
            <Settings2 size={14} />
            {label("retentionSettings")}
          </Link>
        )}
      </header>
      {kinds.length === 0 ? (
        <p
          role="alert"
          className="rounded-xl border border-status-warning/30 bg-status-warning/5 p-4 text-sm text-status-warning"
        >
          {label("noAccess")}
        </p>
      ) : (
        <>
          <nav
            aria-label={label("views")}
            className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
          >
            {tabs
              .filter((tab) => tab.visible)
              .map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={view === tab.value}
                  onClick={() => setView(tab.value)}
                  className={`rounded-lg px-3 py-2 text-sm ${view === tab.value ? "bg-primary/15 font-medium text-primary" : "text-text-secondary hover:bg-surface"}`}
                >
                  {label(`view.${tab.value}`)}
                </button>
              ))}
          </nav>
          {((permissions.includes("backup:read") && view !== "mail") ||
            (permissions.includes("mail:read") && view !== "backups")) && (
            <div className="grid items-start gap-4 xl:grid-cols-2">
              {permissions.includes("backup:read") && view !== "mail" && (
                <BackupOperationsCard
                  query={readiness.backups}
                  permissions={permissions}
                  busy={actions.busy}
                  onAction={actions.open}
                />
              )}
              {permissions.includes("mail:read") && view !== "backups" && (
                <MailOperationsCard
                  query={readiness.mail}
                  permissions={permissions}
                  busy={actions.busy}
                  onAction={actions.open}
                />
              )}
            </div>
          )}
          {actions.queued && (
            <p
              role="status"
              className="rounded-lg border border-status-success/30 bg-status-success/5 p-3 text-sm text-status-success"
            >
              {t("adminSettings.operations.queued")}
            </p>
          )}
          {actions.connectionVerified && (
            <p
              role="status"
              className="rounded-lg border border-status-success/30 bg-status-success/5 p-3 text-sm text-status-success"
            >
              {label("connectionVerified")}
            </p>
          )}
          <OperationHistoryPanel
            history={history}
            query={query}
            kinds={kinds}
            selectedAllowed={selectedAllowed}
            permissions={permissions}
            busy={actions.busy}
            onFilter={setFilter}
            onShowAvailable={() => setView("history")}
            onAction={actions.open}
          />
        </>
      )}
      <OperationActionDialog actions={actions} />
    </div>
  );
}
