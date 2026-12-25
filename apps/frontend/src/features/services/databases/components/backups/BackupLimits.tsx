import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { databaseButton, databaseField } from "../DatabaseCatalog";
import type { DatabaseWorkspace } from "@shared/types";
type Action = (run: () => Promise<unknown>) => Promise<void>;
export function BackupLimits({
  view,
  base,
  action,
  busy,
}: {
  view: DatabaseWorkspace;
  base: string;
  action: Action;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [manualLimit, setManual] = useState(view.limits.manualLimit);
  const [automaticLimit, setAutomatic] = useState(view.limits.automaticLimit);
  const [storage, setStorage] = useState(
    Math.round(view.limits.maxBytes / 1048576),
  );
  return (
    <details className="rounded-lg border border-border-subtle p-3">
      <summary className="cursor-pointer text-xs">
        {t("serviceDatabases.workspace.limits")}
      </summary>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void action(() =>
            api.patch(`${base}/policy`, {
              manualLimit,
              automaticLimit,
              maxBytes: storage * 1048576,
            }),
          );
        }}
      >
        {[
          ["manualLimit", manualLimit, setManual],
          ["automaticLimit", automaticLimit, setAutomatic],
          ["storageLimit", storage, setStorage],
        ].map(([key, value, setter]) => (
          <label key={String(key)} className="space-y-1 text-xs">
            {t(`serviceDatabases.workspace.${key}`)}
            <input
              className={databaseField}
              type="number"
              min="1"
              max={key === "storageLimit" ? 102400 : 100}
              value={value as number}
              onChange={(event) =>
                (setter as (value: number) => void)(Number(event.target.value))
              }
            />
          </label>
        ))}
        <button className={databaseButton} disabled={busy}>
          {t("serviceDatabases.workspace.save")}
        </button>
      </form>
    </details>
  );
}
