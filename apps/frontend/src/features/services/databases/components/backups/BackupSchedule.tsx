import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { databaseButton, databaseField } from "../DatabaseCatalog";
import type { DatabaseWorkspace } from "@shared/types";
type Action = (run: () => Promise<unknown>) => Promise<void>;
export function BackupSchedule({
  view,
  base,
  userId,
  action,
  busy,
}: {
  view: DatabaseWorkspace;
  base: string;
  userId: string;
  action: Action;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(view.schedule?.enabled ?? false);
  const [time, setTime] = useState(
    `${String(view.schedule?.hour ?? 2).padStart(2, "0")}:${String(view.schedule?.minute ?? 0).padStart(2, "0")}`,
  );
  const [keep, setKeep] = useState(
    view.schedule?.keep ?? Math.min(7, view.limits.automaticLimit),
  );
  return (
    <form
      className="space-y-3 rounded-lg border border-border-subtle p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const [hour, minute] = time.split(":").map(Number);
        void action(() =>
          api.patch(`${base}/schedule`, {
            enabled,
            hour,
            minute,
            keep,
            userId,
          }),
        );
      }}
    >
      <h3 className="text-sm font-medium">
        {t("serviceDatabases.workspace.schedule")}
      </h3>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          {t("serviceDatabases.enabled")}
        </label>
        <label className="space-y-1 text-xs">
          {t("serviceDatabases.workspace.utc")}
          <input
            className={databaseField}
            type="time"
            required
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
        <label className="space-y-1 text-xs">
          {t("serviceDatabases.workspace.keep")}
          <input
            className={databaseField}
            type="number"
            min="1"
            max={view.limits.automaticLimit}
            value={keep}
            onChange={(event) => setKeep(Number(event.target.value))}
          />
        </label>
        <button className={databaseButton} disabled={busy || !userId}>
          {t("serviceDatabases.workspace.save")}
        </button>
      </div>
      {view.schedule?.nextAt && (
        <p className="text-xs text-text-secondary">
          {t("serviceDatabases.workspace.nextRun")}:{" "}
          {new Date(view.schedule.nextAt).toLocaleString()}
        </p>
      )}
    </form>
  );
}
