import {
  serviceDate,
  serviceNumber,
} from "@/entities/service/lib/serviceFormatting";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { useServicePermission } from "../../access/ServiceAccessContext";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Archive, Download, RotateCcw, Trash2 } from "lucide-react";
import type { ServiceBackupList, ServiceBackupProvider } from "@shared/types";
import { BackupStorageSummary } from "../backups/BackupStorageSummary";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import {
  workspaceCommand,
  downloadBackup,
  type ServiceBackup,
} from "@/entities/service/api/workspace.api";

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
  const [notice, setNotice] = useState("");
  const [provider, setProvider] = useState<ServiceBackupProvider | "">("");
  const [confirm, setConfirm] = useState<{
    operation: "backup.restore" | "backup.remove" | "backup.prune";
    backup?: ServiceBackup;
  } | null>(null);
  const query = useQuery({
    queryKey: ["service-backups", serviceId, userId],
    queryFn: ({ signal }) =>
      workspaceCommand<ServiceBackupList>(serviceId, "backup.list", {}, signal),
    retry: false,
  });
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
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
  const storage = query.data?.storage;
  const selectedProvider = provider || storage?.defaultProvider || "archive";
  const hasRestic = storage?.availableProviders.includes("restic") ?? false;
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Archive size={20} />
          {tr("backups")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {hasRestic && (
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              {tr("backupStorage.provider")}
              <select
                value={selectedProvider}
                disabled={busy || !canCreate}
                onChange={(event) =>
                  setProvider(event.target.value as ServiceBackupProvider)
                }
                className="rounded-lg border border-border-subtle bg-bg px-2 py-2 text-sm text-text-primary"
              >
                {storage?.availableProviders.map((item) => (
                  <option key={item} value={item}>
                    {tr(`backupStorage.${item}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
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
              void run(() =>
                workspaceCommand(
                  serviceId,
                  "backup.create",
                  storage ? { backupProvider: selectedProvider } : {},
                ),
              )
            }
          >
            {tr("createBackup")}
          </button>
        </div>
      </header>
      <p className="text-sm leading-6 text-text-secondary">
        {tr("backupsNote")}
      </p>
      {storage && <BackupStorageSummary storage={storage} />}
      <div className="flex flex-wrap gap-2">
        <button
          className={button}
          disabled={busy || query.isFetching}
          onClick={() => void query.refetch()}
        >
          {tr("refresh")}
        </button>
        {hasRestic && storage && storage.repositoryBytes > 0 && (
          <>
            <button
              className={button}
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await workspaceCommand<{ verified: boolean }>(
                    serviceId,
                    "backup.check",
                  );
                  if (result.verified !== true)
                    throw new Error("BACKUP_ENGINE_RESULT_INVALID");
                  setNotice(tr("backupStorage.verified"));
                })
              }
            >
              {tr("backupStorage.check")}
            </button>
            <button
              className={button}
              disabled={busy || !canRemove}
              onClick={() =>
                canRemove && setConfirm({ operation: "backup.prune" })
              }
            >
              {tr("backupStorage.prune")}
            </button>
          </>
        )}
      </div>
      {!hasRestic && (
        <p className="text-xs text-text-secondary">
          {tr("backupStorage.unavailable")}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-300">
          {notice}
        </p>
      )}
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
                  {backup.pendingDeletion && (
                    <span className="ml-2 text-xs text-amber-300">
                      {tr("backupStorage.pendingDeletion")}
                    </span>
                  )}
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
                <p className="mt-1 text-xs text-text-secondary">
                  {tr(
                    `backupStorage.${backup.provider === "restic" ? "restic" : "archive"}`,
                  )}
                  {backup.provider === "restic" &&
                    backup.addedBytes !== undefined && (
                      <>
                        {" "}
                        · {tr("backupStorage.added")}:{" "}
                        {serviceNumber(
                          backup.addedBytes / 1048576,
                          language,
                          2,
                        )}{" "}
                        MiB
                      </>
                    )}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  className={button}
                  disabled={busy || !canDownload || backup.pendingDeletion}
                  title={
                    !canDownload ? t("services.access.menuDenied") : undefined
                  }
                  aria-label={tr("download")}
                  onClick={() =>
                    canDownload &&
                    void run(() =>
                      downloadBackup(serviceId, backup.id, backup.format),
                    )
                  }
                >
                  <Download size={16} />
                </button>
                <button
                  className={button}
                  disabled={
                    busy ||
                    !canRestore ||
                    backup.pendingDeletion ||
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
          confirm?.operation === "backup.prune"
            ? "backupStorage.pruneTitle"
            : confirm?.operation === "backup.restore"
              ? "confirmRestore"
              : "confirmRemove",
        )}
        description={tr(
          confirm?.operation === "backup.prune"
            ? "backupStorage.pruneHelp"
            : confirm?.operation === "backup.restore"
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
                ...(confirm.backup ? { backupId: confirm.backup.id } : {}),
              }),
            );
        }}
      />
    </section>
  );
}
