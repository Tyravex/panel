import { usePluginManagementTranslation } from "../../i18n/pluginManagement";
import type { PluginBatchRow } from "../model/types";
const tones = {
  pending: "text-text-secondary",
  running: "text-primary",
  succeeded: "text-emerald-400",
  failed: "text-rose-400",
  unknown: "text-amber-300",
  cancelled: "text-text-secondary",
};
export function PluginBatchRows({ rows }: { rows: PluginBatchRow[] }) {
  const { t } = usePluginManagementTranslation();
  return (
    <ul className="max-h-[45vh] divide-y divide-border-subtle overflow-y-auto rounded-xl border border-border-subtle">
      {rows.map(({ target, status, error }) => (
        <li key={target.id} className="space-y-1 p-3 text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <strong className="break-words text-sm">{target.name}</strong>
            <span className={tones[status]}>{t(`batchStatus_${status}`)}</span>
          </div>
          <p className="break-words text-text-secondary">
            {target.installedVersion ? `${target.installedVersion} → ` : ""}
            {target.version} · {target.source}
          </p>
          <code className="break-all text-text-secondary">{target.id}</code>
          {error && (
            <p className={tones[status]}>
              {t(
                error === "BATCH_UNKNOWN"
                  ? "batchUnknownHelp"
                  : [
                        "PLUGIN_CATALOG_CHANGED",
                        "PLUGIN_UPDATE_CONFLICT",
                      ].includes(error)
                    ? "batchChanged"
                    : "batchFailed",
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
