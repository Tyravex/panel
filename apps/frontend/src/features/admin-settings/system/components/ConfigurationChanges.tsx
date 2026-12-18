import { useTranslation } from "react-i18next";
import type {
  ConfigurationChange,
  ConfigurationSection,
  AlertSettings,
  AlertRecipientDirectory,
} from "@shared/types";
import {
  configurationDisplayChanges,
  configurationTechnicalChanges,
} from "../lib/configurationPresentation";
import {
  configurationPathLabel,
  configurationValueLabel,
} from "../lib/configurationLabels";

export function ConfigurationChanges({
  changes,
  section,
  version,
  beforeSettings,
  afterSettings,
  directory,
}: {
  changes: readonly ConfigurationChange[];
  section?: ConfigurationSection;
  version?: number;
  beforeSettings?: AlertSettings;
  afterSettings?: AlertSettings;
  directory?: AlertRecipientDirectory;
}) {
  const { t } = useTranslation();
  const rows = configurationDisplayChanges(
    changes,
    beforeSettings,
    afterSettings,
  );
  if (!changes.length)
    return (
      <p className="text-sm text-text-secondary">
        {t("adminSettings.workspace.noDifferences")}
      </p>
    );
  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {section && (
          <h3 className="font-semibold">
            {t(`adminSettings.configuration.sections.${section}`)}
          </h3>
        )}
        <p className="text-xs text-text-secondary">
          {t("adminSettings.changePreview.count", { count: rows.length })}
          {version !== undefined && ` · v${version} → v${version + 1}`}
        </p>
      </header>
      <div className="overflow-hidden rounded-xl border border-border-subtle">
        <table className="block w-full table-fixed text-left text-xs sm:table sm:text-sm">
          <thead className="hidden bg-background/40 text-xs text-text-secondary sm:table-header-group">
            <tr>
              {["setting", "before", "after"].map((key) => (
                <th
                  key={key}
                  scope="col"
                  className={`p-3 ${key === "setting" ? "w-[40%]" : "w-[30%]"}`}
                >
                  {t(`adminSettings.changePreview.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block divide-y divide-border-subtle sm:table-row-group">
            {rows.map((row, index) => (
              <tr
                key={`${row.field}:${index}`}
                className="block space-y-2 p-3 sm:table-row sm:space-y-0 sm:p-0"
              >
                <th
                  scope="row"
                  className="block break-words align-top font-medium [overflow-wrap:anywhere] sm:table-cell sm:p-3"
                >
                  {configurationPathLabel(row.path, { t })}
                </th>
                <td className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 break-words align-top text-status-danger [overflow-wrap:anywhere] sm:table-cell sm:p-3">
                  <span className="text-text-secondary sm:hidden">
                    {t("adminSettings.changePreview.before")}
                  </span>
                  <span>
                    {configurationValueLabel(row.before, row.path, {
                      t,
                      section,
                      directory,
                      settings: beforeSettings,
                    })}
                  </span>
                </td>
                <td className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 break-words align-top text-status-success [overflow-wrap:anywhere] sm:table-cell sm:p-3">
                  <span className="text-text-secondary sm:hidden">
                    {t("adminSettings.changePreview.after")}
                  </span>
                  <span>
                    {configurationValueLabel(row.after, row.path, {
                      t,
                      section,
                      directory,
                      settings: afterSettings,
                    })}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="rounded-xl border border-border-subtle bg-background/30 text-xs">
        <summary className="cursor-pointer p-3 font-medium">
          {t("adminSettings.changePreview.technical")}
        </summary>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words border-t border-border-subtle p-3 [overflow-wrap:anywhere]">
          {JSON.stringify(configurationTechnicalChanges(changes), null, 2)}
        </pre>
      </details>
    </div>
  );
}
