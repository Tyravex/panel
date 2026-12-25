import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { databaseButton, databaseField } from "../DatabaseCatalog";
import type { DatabaseBackupSummary } from "@shared/types";
type Action = (run: () => Promise<unknown>) => Promise<void>;
export function CloneBackup({
  backup,
  base,
  userId,
  action,
  busy,
}: {
  backup: DatabaseBackupSummary;
  base: string;
  userId: string;
  action: Action;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  return (
    <details className="mt-3 rounded-lg border border-primary/30 p-3 text-xs">
      <summary className="cursor-pointer font-medium text-primary">
        {t("serviceDatabases.workspace.clone")}
      </summary>
      <form
        className="mt-3 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void action(() =>
            api.post(`${base}/operations/CLONE`, {
              userId,
              backupId: backup.id,
              name: name.trim(),
            }),
          );
        }}
      >
        <p className="text-text-secondary">
          {t("serviceDatabases.workspace.cloneHelp")}
        </p>
        <label className="block">
          {t("serviceDatabases.name")}
          <input
            className={`${databaseField} mt-1`}
            maxLength={100}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button
          className={`${databaseButton} bg-primary text-white`}
          disabled={busy || !userId || !name.trim()}
        >
          {t("serviceDatabases.workspace.clone")}
        </button>
      </form>
    </details>
  );
}
