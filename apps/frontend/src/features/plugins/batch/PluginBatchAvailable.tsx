import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { usePluginBatch } from "./PluginBatchContext";
import { PluginBatchCheckbox } from "./PluginBatchCheckbox";
export function PluginBatchAvailable() {
  const batch = usePluginBatch();
  const { t } = usePluginManagementTranslation();
  const available =
    batch?.targets.filter((target) => target.action === "install") ?? [];
  if (!batch?.canManage || !available.length) return null;
  return (
    <section className="space-y-3 rounded-xl border border-border-subtle p-4">
      <h2 className="text-sm font-semibold">{t("batchAvailable")}</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {available.map((target) => (
          <div
            key={target.id}
            className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong className="text-sm">{target.name}</strong>
              <PluginBatchCheckbox id={target.id} />
            </div>
            <p className="text-xs text-text-secondary">
              {target.version} · {target.source}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
