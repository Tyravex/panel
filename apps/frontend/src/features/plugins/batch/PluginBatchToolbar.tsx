import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { usePluginBatch } from "./PluginBatchContext";
import { PLUGIN_BATCH_LIMIT } from "./model/types";
export function PluginBatchToolbar() {
  const batch = usePluginBatch();
  const { t } = usePluginManagementTranslation();
  if (!batch?.canManage || !batch.targets.length) return null;
  return (
    <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface p-3 text-xs shadow-sm">
      <button
        type="button"
        className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
        disabled={batch.busy || !batch.targets.length}
        onClick={batch.selectAll}
      >
        {t("batchSelectAll")}
      </button>
      <button
        type="button"
        className="px-2 py-2 disabled:opacity-40"
        disabled={batch.busy || !batch.selected.length}
        onClick={batch.clear}
      >
        {t("batchClear")}
      </button>
      <span className="mr-auto text-text-secondary">
        {t("batchSelected")}: {batch.selected.length} / {PLUGIN_BATCH_LIMIT}
      </span>
      {(["install", "update"] as const).map((action) => {
        if (!batch.targets.some((target) => target.action === action))
          return null;
        const count = batch.selected.filter(
          (target) => target.action === action,
        ).length;
        return (
          <button
            key={action}
            type="button"
            disabled={batch.busy || !count}
            onClick={() => batch.open(action)}
            className="rounded-lg bg-primary px-3 py-2 font-medium text-white disabled:opacity-40"
          >
            {t(action === "install" ? "batchInstall" : "batchUpdate")} ({count})
          </button>
        );
      })}
    </div>
  );
}
