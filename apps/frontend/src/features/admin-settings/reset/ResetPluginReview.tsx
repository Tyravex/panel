import { useTranslation } from "react-i18next";
import type { PanelResetPlan } from "@shared/types";

export function ResetPluginReview({ plan }: { plan: PanelResetPlan }) {
  const { t } = useTranslation();
  if (!plan.plugins?.length && !plan.unknownPluginSchemas?.length) return null;
  return (
    <section className="space-y-3 rounded-xl border border-border-subtle p-4">
      <h3 className="font-semibold">{t("panelReset.plugins.title")}</h3>
      <p className="text-sm text-text-secondary">
        {t("panelReset.plugins.help")}
      </p>
      <ul className="space-y-3">
        {plan.plugins?.map((plugin) => (
          <li
            key={plugin.id}
            className="rounded-lg border border-border-subtle p-3 text-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-all font-medium">
                  {plugin.id}
                  {plugin.version && ` · ${plugin.version}`}
                </p>
                <p className="mt-1 break-all text-xs text-text-secondary">
                  {plugin.schema ?? t("panelReset.plugins.packageFiles")}
                </p>
              </div>
              <span
                className={
                  plugin.retained ? "text-emerald-400" : "text-red-400"
                }
              >
                {t(plugin.retained ? "panelReset.retain" : "panelReset.remove")}
              </span>
            </div>
            {plugin.orphaned && (
              <p className="mt-2 text-xs text-amber-300">
                {t("panelReset.plugins.orphaned")}
              </p>
            )}
            {plugin.tables.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-text-secondary">
                  {t("panelReset.dataDetails")}
                </summary>
                <dl className="mt-2 space-y-1">
                  {plugin.tables.map((table) => (
                    <div
                      key={table.name}
                      className="flex flex-wrap justify-between gap-2"
                    >
                      <dt className="break-all font-mono">{table.name}</dt>
                      <dd>
                        {t("panelReset.records")}: {table.count}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </li>
        ))}
      </ul>
      {!!plan.unknownPluginSchemas?.length && (
        <p className="break-all text-sm text-amber-300">
          {t("panelReset.plugins.unknownSchemas")}:{" "}
          {plan.unknownPluginSchemas.join(", ")}
        </p>
      )}
    </section>
  );
}
