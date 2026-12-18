import { Archive, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { useOperationReadiness } from "../hooks/useOperationReadiness";
import type { SystemOperationAction } from "../hooks/useSystemOperationActions";

export function BackupOperationsCard({
  query,
  permissions,
  busy,
  onAction,
}: {
  query: ReturnType<typeof useOperationReadiness>["backups"];
  permissions: readonly string[];
  busy: boolean;
  onAction(action: SystemOperationAction): void;
}) {
  const { t, i18n } = useTranslation(),
    label = (key: string) => t(`adminSettings.operations.${key}`);
  const storage = query.data?.storage;
  const pending = query.data?.items.some(
    (item) =>
      item.kind === "PANEL_BACKUP" &&
      ["PENDING", "RUNNING"].includes(item.status),
  );
  const full =
    storage?.limitBytes != null && storage.usedBytes >= storage.limitBytes;
  const format = (bytes: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(
      bytes / 1048576,
    ) + " MiB";
  return (
    <section
      aria-label={label("backupOperations")}
      className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Archive size={17} />
          {label("backupOperations")}
        </h2>
        <span
          className={`rounded-lg border px-2 py-0.5 text-xs ${query.data?.readiness.ready ? "border-status-success/30 text-status-success" : "border-status-warning/30 text-status-warning"}`}
        >
          {query.isPending
            ? t("common.loading")
            : label(query.data?.readiness.ready ? "ready" : "setupRequired")}
        </span>
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {label("backupScope")}
      </p>
      {query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {t("adminSettings.workspace.operations.readinessFailed")}
        </p>
      )}
      {!query.isPending && !query.data?.readiness.ready && (
        <p className="text-xs text-text-secondary">{label("backupSetup")}</p>
      )}
      {storage && (
        <dl className="grid gap-3 rounded-lg border border-border-subtle bg-background p-3 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-text-secondary">{label("manual")}</dt>
            <dd className="mt-1 font-semibold">
              {storage.manualCount} / {storage.manualLimit}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{label("automatic")}</dt>
            <dd className="mt-1 font-semibold">
              {storage.automaticCount} / {storage.automaticLimit}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{label("storage")}</dt>
            <dd className="mt-1 font-semibold">
              {format(storage.usedBytes)} /{" "}
              {storage.limitBytes === null
                ? t("adminSettings.overview.unlimited")
                : format(storage.limitBytes)}
            </dd>
          </div>
        </dl>
      )}
      {full && (
        <p role="status" className="text-xs text-status-warning">
          {label("errors.BACKUP_STORAGE_LIMIT")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {permissions.includes("backup:create") && (
          <button
            type="button"
            disabled={
              busy ||
              query.isError ||
              !query.data?.readiness.ready ||
              pending ||
              full
            }
            onClick={() => onAction({ type: "create" })}
            className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {label("create")}
          </button>
        )}
        <Link
          to="/admin/settings/backups"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-sm"
        >
          <Settings2 size={14} />
          {t("adminSettings.workspace.operations.backupSettings")}
        </Link>
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {label("restoreHelp")}
      </p>
    </section>
  );
}
