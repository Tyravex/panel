import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { databaseButton, databaseField } from "../DatabaseCatalog";
import type { DatabaseBackupSummary } from "@shared/types";
type Action = (run: () => Promise<unknown>) => Promise<void>;
export function RestoreBackup({
  backup,
  base,
  name,
  userId,
  action,
  busy,
}: {
  backup: DatabaseBackupSummary;
  base: string;
  name: string;
  userId: string;
  action: Action;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [confirmation, setConfirmation] = useState("");
  const [ack, setAck] = useState(false);
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-amber-300">
        {t("serviceDatabases.workspace.restore")}
      </summary>
      <div className="mt-2 space-y-2 rounded-lg border border-amber-500/30 p-3">
        <p className="text-amber-300">
          {t("serviceDatabases.workspace.restoreWarning")}
        </p>
        <label className="block">
          {t("serviceDatabases.workspace.confirmName", { name })}
          <input
            className={`${databaseField} mt-1`}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={ack}
            onChange={(event) => setAck(event.target.checked)}
          />
          {t("serviceDatabases.workspace.quiesced")}
        </label>
        <button
          className={`${databaseButton} border-amber-500/40 text-amber-300`}
          disabled={busy || !userId || confirmation !== name || !ack}
          onClick={() =>
            void action(() =>
              api.post(
                `${base}/operations/${backup.origin === "upload" ? "IMPORT" : "RESTORE"}`,
                { userId, backupId: backup.id, confirmation },
              ),
            )
          }
        >
          {t("serviceDatabases.workspace.restore")}
        </button>
      </div>
    </details>
  );
}
