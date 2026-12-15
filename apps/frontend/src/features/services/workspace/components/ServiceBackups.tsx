import {
  serviceDate,
  serviceNumber,
} from "@/features/services/lib/serviceFormatting";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { useServicePermission } from "../../access/ServiceAccessContext";
import { useAuthStore } from "@/app/store/auth.store";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Archive, Download, RotateCcw, Trash2 } from "lucide-react";
import { workspaceError } from "@/features/services/workspace/lib/workspaceError";
import {
  workspaceCommand,
  downloadBackup,
  type ServiceBackup,
} from "../api/workspaceApi";

export function ServiceBackups({
  serviceId,
  running,
}: {
  serviceId: string;
  running?: boolean;
}) {
  const userId = useAuthStore((state) => state.user?.id);
  const canCreate = useServicePermission("service:backups:create");
  const canRestore = useServicePermission("service:backups:restore");
  const canRemove = useServicePermission("service:backups:delete");
  const canDownload = useServicePermission("service:backups:download");
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const tr = (key: string) => t(`services.live.${key}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<{
    operation: "backup.restore" | "backup.remove";
    backup: ServiceBackup;
  } | null>(null);
  const query = useQuery({
    queryKey: ["service-backups", serviceId, userId],
    queryFn: ({ signal }) =>
      workspaceCommand<{ backups: ServiceBackup[]; limit: number }>(
        serviceId,
        "backup.list",
        {},
        signal,
      ),
    retry: false,
  });
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setConfirm(null);
      await query.refetch();
    } catch (reason) {
      setError(workspaceError(reason, t));
    } finally {
      setBusy(false);
    }
  }
  const button =
    "inline-flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Archive size={20} />
          {tr("backups")}
        </h2>
        <button
          className={button}
          disabled={
            !canCreate ||
            busy ||
            running !== false ||
            !query.data ||
            query.data.backups.length >= query.data.limit
          }
          onClick={() =>
            canCreate &&
            void run(() => workspaceCommand(serviceId, "backup.create"))
          }
        >
          {tr("createBackup")}
        </button>
      </header>
      <p className="text-sm leading-6 text-text-secondary">
        {tr("backupsNote")}
      </p>
      {running !== false && (
        <p className="text-sm text-amber-300">{tr("stopForBackup")}</p>
      )}
      {(error || query.isError) && (
        <p role="alert" className="text-red-300">
          {error || workspaceError(query.error, t)}
        </p>
      )}
      {(busy || query.isPending) && <p role="status">{t("common.loading")}</p>}
      <div className="space-y-3">
        {query.data?.backups.map((backup) => (
          <article
            key={backup.id}
            className="space-y-3 rounded-xl border border-border-subtle p-4"
          >
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <h3 className="font-medium">
                  {serviceDate(backup.createdAt, language)}
                  {backup.safety && (
                    <span className="ml-2 text-xs text-amber-300">
                      {tr("safetyBackup")}
                    </span>
                  )}
                  {backup.scope === "volume" && (
                    <span className="ml-2 text-xs text-primary">
                      <Link
                        to={`/services/${serviceId}/software`}
                        className="underline"
                      >
                        {tr("fullVolumeBackup")}
                      </Link>
                    </span>
                  )}
                </h3>
                <p className="mt-1 text-xs text-text-secondary">
                  {serviceNumber(backup.bytes / 1048576, language, 2)} MiB ·{" "}
                  {backup.files} {tr("filesCount")} · {backup.skipped}{" "}
                  {tr("skipped")}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  className={button}
                  disabled={busy || !canDownload}
                  title={
                    !canDownload ? t("services.access.menuDenied") : undefined
                  }
                  aria-label={tr("download")}
                  onClick={() =>
                    canDownload &&
                    void run(() => downloadBackup(serviceId, backup.id))
                  }
                >
                  <Download size={16} />
                </button>
                <button
                  className={button}
                  disabled={
                    busy ||
                    !canRestore ||
                    running !== false ||
                    backup.scope === "volume"
                  }
                  onClick={() =>
                    canRestore &&
                    setConfirm({ operation: "backup.restore", backup })
                  }
                >
                  <RotateCcw size={16} />
                  {tr("restore")}
                </button>
                <button
                  className={button}
                  disabled={busy || !canRemove}
                  title={
                    !canRemove ? t("services.access.menuDenied") : undefined
                  }
                  aria-label={tr("remove")}
                  onClick={() =>
                    canRemove &&
                    setConfirm({ operation: "backup.remove", backup })
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <details className="text-xs text-text-secondary">
              <summary>SHA-256</summary>
              <p className="mt-2 break-all font-mono">{backup.sha256}</p>
            </details>
          </article>
        ))}
      </div>
      {query.data && !query.data.backups.length && (
        <p className="text-text-secondary">{tr("noBackups")}</p>
      )}
      <ConfirmDialog
        open={!!confirm}
        busy={busy}
        destructive
        title={tr(
          confirm?.operation === "backup.restore"
            ? "confirmRestore"
            : "confirmRemove",
        )}
        description={tr(
          confirm?.operation === "backup.restore"
            ? "restoreNote"
            : "removeBackupNote",
        )}
        confirmLabel={tr("confirm")}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (
            confirm &&
            (confirm.operation === "backup.restore" ? canRestore : canRemove)
          )
            void run(() =>
              workspaceCommand(serviceId, confirm.operation, {
                backupId: confirm.backup.id,
              }),
            );
        }}
      />
    </section>
  );
}
