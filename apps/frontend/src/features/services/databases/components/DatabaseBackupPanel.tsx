import { RestoreBackup } from "./backups/RestoreBackup";
import { BackupLimits } from "./backups/BackupLimits";
import { BackupSchedule } from "./backups/BackupSchedule";
import { CloneBackup } from "./backups/CloneBackup";
import { useDatabaseWorkspace } from "../hooks/useDatabaseWorkspace";
import { Link } from "react-router-dom";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "@/shared/api/client";
import { databaseButton, databaseField } from "./DatabaseCatalog";

export function DatabaseBackupPanel({
  base,
  name,
  userId,
  accountAdmin,
  can,
  admin,
  history = false,
}: {
  base: string;
  name: string;
  userId: string;
  accountAdmin: boolean;
  can: (key: string) => boolean;
  admin: boolean;
  history?: boolean;
}) {
  const { confirm, confirmationDialog } = useConfirmation();
  const { t } = useTranslation();
  const { view, busy, error, setError, action } = useDatabaseWorkspace(base);
  const [review, setReview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active =
    view?.operations.some((operation) =>
      ["QUEUED", "RUNNING", "UNKNOWN"].includes(operation.status),
    ) ?? false;
  const disabled = busy || active || !userId;
  const size = (bytes: string | number) =>
    `${(Number(bytes) / 1048576).toFixed(2)} MiB`;
  return (
    <div className="space-y-3">
      {confirmationDialog}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      {view?.state === "migration-required" && (
        <p className="rounded-lg border border-amber-500/30 p-3 text-xs text-amber-300">
          {t("serviceDatabases.migrationRequired")}
        </p>
      )}
      {view?.state === "ready" && (
        <>
          {history ? (
            <div className="space-y-2">
              {view.operations.map((operation) => (
                <article
                  key={operation.id}
                  className="space-y-2 rounded-lg border border-border-subtle p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <strong>
                      {t(`serviceDatabases.workspace.kinds.${operation.kind}`)}
                    </strong>
                    <span
                      className={
                        operation.status === "COMPLETED"
                          ? "text-emerald-400"
                          : ["FAILED", "UNKNOWN"].includes(operation.status)
                            ? "text-red-300"
                            : "text-primary"
                      }
                    >
                      {t(
                        `serviceDatabases.workspace.states.${operation.status}`,
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {new Date(operation.createdAt).toLocaleString()} ·{" "}
                    {t(`serviceDatabases.workspace.phases.${operation.phase}`)}{" "}
                    · {size(operation.bytes)}
                  </p>
                  {operation.errorCode && (
                    <p className="text-xs text-amber-300">
                      {t(
                        `serviceDatabases.workspace.errors.${operation.errorCode}`,
                        { defaultValue: t("serviceDatabases.failed") },
                      )}
                    </p>
                  )}
                  <code className="text-[10px] text-text-secondary">
                    {operation.id}
                  </code>
                  {operation.destinationId && (
                    <Link
                      className="block text-xs text-primary"
                      to={`${base.replace(/\/[^/]+\/workspace$/, "")}/${operation.destinationId}`}
                    >
                      {t("serviceDatabases.workspace.openDestination")}
                    </Link>
                  )}
                  {admin && operation.status === "UNKNOWN" && (
                    <details className="text-xs">
                      <summary>
                        {t("serviceDatabases.workspace.review")}
                      </summary>
                      <p className="my-2 text-amber-300">
                        {t("serviceDatabases.workspace.reviewHelp")}
                      </p>
                      <input
                        className={databaseField}
                        value={review}
                        onChange={(event) => setReview(event.target.value)}
                        placeholder={operation.id}
                      />
                      <button
                        className={`${databaseButton} mt-2`}
                        disabled={busy || review !== operation.id}
                        onClick={() =>
                          void action(() =>
                            api.post(
                              `${base}/operations/${operation.id}/resolve`,
                              { confirmation: review },
                            ),
                          )
                        }
                      >
                        {t("serviceDatabases.workspace.review")}
                      </button>
                    </details>
                  )}
                </article>
              ))}
              {!view.operations.length && (
                <p className="text-sm text-text-secondary">
                  {t("serviceDatabases.workspace.noHistory")}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background/50 p-3 text-xs">
                <span>
                  {t("serviceDatabases.workspace.storage")}:{" "}
                  {size(view.limits.usedBytes)} / {size(view.limits.maxBytes)}
                </span>
                <span>
                  {t("serviceDatabases.workspace.manualLimit")}:{" "}
                  {view.limits.manualLimit} ·{" "}
                  {t("serviceDatabases.workspace.automaticLimit")}:{" "}
                  {view.limits.automaticLimit}
                </span>
              </div>
              {!view.capabilities.backup && (
                <p className="rounded-lg border border-amber-500/30 p-3 text-xs text-amber-300">
                  {t("serviceDatabases.workspace.toolsHelp")}
                </p>
              )}
              <p className="text-xs text-text-secondary">
                {t("serviceDatabases.workspace.consistency")}
              </p>
              <div className="flex flex-wrap gap-2">
                {can("backups:create") && (
                  <button
                    className={databaseButton}
                    disabled={disabled || !view.capabilities.backup}
                    onClick={() =>
                      void action(() =>
                        api.post(`${base}/operations/BACKUP`, { userId }),
                      )
                    }
                  >
                    {t("serviceDatabases.workspace.createBackup")}
                  </button>
                )}
                {can("export") && (
                  <button
                    className={databaseButton}
                    disabled={disabled || !view.capabilities.backup}
                    onClick={() =>
                      void action(() =>
                        api.post(`${base}/operations/EXPORT`, { userId }),
                      )
                    }
                  >
                    {t("serviceDatabases.workspace.export")}
                  </button>
                )}
                {can("import") && (
                  <>
                    <input
                      ref={input}
                      type="file"
                      className="hidden"
                      accept=".sql,.dump,.gz,.archive"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        if (file.size > 32 * 1048576) {
                          setError(
                            t(
                              "serviceDatabases.workspace.errors.DATABASE_IMPORT_LIMIT",
                            ),
                          );
                          return;
                        }
                        const form = new FormData();
                        form.append("file", file);
                        void action(() => api.post(`${base}/upload`, form));
                      }}
                    />
                    <button
                      className={databaseButton}
                      disabled={busy || active}
                      onClick={() => input.current?.click()}
                    >
                      {t("serviceDatabases.workspace.upload")}
                    </button>
                  </>
                )}
              </div>
              <p className="text-[11px] text-text-secondary">
                {t("serviceDatabases.workspace.importHelp")}
              </p>
              <div className="space-y-2">
                {view.backups.map((backup) => (
                  <article
                    key={backup.id}
                    className="rounded-lg border border-border-subtle p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <strong className="text-xs">
                          {t(
                            `serviceDatabases.workspace.origins.${backup.origin}`,
                          )}{" "}
                          · {backup.engine}
                        </strong>
                        <p className="text-xs text-text-secondary">
                          {new Date(backup.createdAt).toLocaleString()} ·{" "}
                          {size(backup.bytes)} · {backup.format}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {can("backups:download") && (
                          <a
                            className={databaseButton}
                            href={`${api.defaults.baseURL}${base}/backups/${backup.id}/download`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t("serviceDatabases.workspace.download")}
                          </a>
                        )}
                        {can("backups:delete") && (
                          <button
                            className={`${databaseButton} text-red-300`}
                            disabled={busy || active}
                            onClick={async () => {
                              if (
                                await confirm(
                                  t("serviceDatabases.workspace.deleteConfirm"),
                                )
                              )
                                void action(() =>
                                  api.delete(`${base}/backups/${backup.id}`),
                                );
                            }}
                          >
                            {t("serviceDatabases.delete")}
                          </button>
                        )}
                      </div>
                    </div>
                    <details className="mt-2 text-[10px] text-text-secondary">
                      <summary>SHA-256</summary>
                      <code className="break-all">{backup.sha256}</code>
                    </details>
                    {view.capabilities.restore &&
                      can("manage") &&
                      can("backups:restore") &&
                      (backup.origin !== "upload" || can("import")) && (
                        <CloneBackup
                          backup={backup}
                          base={base}
                          userId={userId}
                          action={action}
                          busy={busy || active}
                        />
                      )}
                    {accountAdmin &&
                      view.capabilities.restore &&
                      can(
                        backup.origin === "upload"
                          ? "import"
                          : "backups:restore",
                      ) && (
                        <RestoreBackup
                          backup={backup}
                          base={base}
                          name={name}
                          userId={userId}
                          action={action}
                          busy={busy || active}
                        />
                      )}
                  </article>
                ))}
              </div>
              {can("backups:manage") && (
                <BackupSchedule
                  key={base}
                  view={view}
                  base={base}
                  userId={userId}
                  action={action}
                  busy={busy}
                />
              )}
              {admin && (
                <BackupLimits
                  view={view}
                  base={base}
                  action={action}
                  busy={busy}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
