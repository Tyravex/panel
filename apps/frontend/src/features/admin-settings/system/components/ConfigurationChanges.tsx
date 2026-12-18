import { useTranslation } from "react-i18next";
import type { ConfigurationChange } from "@shared/types";

export function ConfigurationChanges({
  changes,
}: {
  changes: readonly ConfigurationChange[];
}) {
  const { t } = useTranslation();
  if (!changes.length)
    return (
      <p className="text-sm text-text-secondary">
        {t("adminSettings.workspace.noDifferences")}
      </p>
    );
  return (
    <div className="space-y-3">
      {changes.map((change) => (
        <section
          key={change.field}
          className="min-w-0 rounded-xl border border-border-subtle p-3 text-sm"
        >
          <h3 className="font-semibold">
            {t(`adminSettings.configuration.fields.${change.field}`)}
          </h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="mb-1 text-xs text-text-secondary">
                {t("adminAudit.before")}
              </p>
              <pre className="whitespace-pre-wrap break-words font-sans text-rose-300">
                {JSON.stringify(change.before, null, 2) ??
                  t("adminSettings.overview.notSet")}
              </pre>
            </div>
            <div className="min-w-0">
              <p className="mb-1 text-xs text-text-secondary">
                {t("adminAudit.after")}
              </p>
              <pre className="whitespace-pre-wrap break-words font-sans text-emerald-300">
                {JSON.stringify(change.after, null, 2) ??
                  t("adminSettings.overview.notSet")}
              </pre>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
