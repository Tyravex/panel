import { usePluginBatch } from "./PluginBatchContext";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { PLUGIN_BATCH_LIMIT, type PluginBatchTarget } from "./model/types";
export function PluginBatchCheckbox({
  id,
  reason,
  action,
  hideUnavailable = false,
}: {
  id: string;
  reason?: string;
  action?: PluginBatchTarget["action"];
  hideUnavailable?: boolean;
}) {
  const batch = usePluginBatch();
  const { t } = usePluginManagementTranslation();
  if (!batch?.canManage) return null;
  const target = batch.targets.find(
    (item) => item.id === id && (!action || item.action === action),
  );
  if (!target && hideUnavailable) return null;
  const checked = batch.selected.some((item) => item.id === id);
  const limited = !checked && batch.selected.length >= PLUGIN_BATCH_LIMIT;
  return (
    <label
      title={!target ? (reason ?? t("batchUnavailable")) : undefined}
      className="inline-flex items-center gap-2 text-xs text-text-secondary"
    >
      <input
        type="checkbox"
        aria-label={`${t("batchSelect")}: ${target?.name ?? id}`}
        checked={checked}
        disabled={!target || batch.busy || limited}
        onChange={() => {
          if (target) batch.toggle(target);
        }}
        className="size-4 accent-primary"
      />
      {t("batchSelect")}
    </label>
  );
}
