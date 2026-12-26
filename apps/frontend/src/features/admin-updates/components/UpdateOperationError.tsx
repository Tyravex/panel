import { useTranslation } from "react-i18next";
import type { PanelUpdateInstallation } from "@shared/types";

/** The executor supplies structured facts, never a raw exception or command output. */
export function UpdateOperationError({
  row,
}: {
  row: PanelUpdateInstallation;
}) {
  const { t } = useTranslation();
  if (!row.error) return null;
  return (
    <div role="alert" className="space-y-2 text-sm text-amber-300">
      <p>
        {t(`panelUpdates.installErrors.${row.error}`, {
          defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
        })}
      </p>
      {!!row.pluginConflicts?.length && (
        <ul className="space-y-2 rounded-lg border border-border-subtle bg-background/50 p-3 text-xs text-text-secondary">
          {row.pluginConflicts.map((plugin) => (
            <li key={plugin.id} className="space-y-1 break-words">
              <p className="font-semibold text-text-primary">
                {plugin.name} <code className="font-normal">({plugin.id})</code>
              </p>
              <p>
                {t("panelUpdates.pluginCompatibility.versions", {
                  installed: plugin.installedVersion,
                  target:
                    plugin.targetVersion ??
                    t("panelUpdates.pluginCompatibility.missing"),
                })}
              </p>
              <p>{t(`panelUpdates.pluginCompatibility.${plugin.reason}`)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
