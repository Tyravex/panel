import { formStyles } from "@/shared/ui/form/styles";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  useWorkspacePreferences,
  defaultWorkspacePreferences,
  type WorkspacePreferences,
} from "@/features/services/workspace/preferences/useWorkspacePreferences";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";

const preferenceLabels = {
  showResources: "services.workspace.appearance.showResources",
  compact: "services.workspace.appearance.compact",
  advanced: "services.workspace.appearance.advanced",
  autoScroll: "services.workspace.console.autoScroll",
  wrapLines: "services.workspace.console.wrap",
  timestamps: "services.workspace.console.timestamps",
} as const;

export function ServiceAppearanceSettings() {
  const { t } = useTranslation();
  const tr = (key: string) => t(`services.appearanceProfile.${key}`);
  const source = useWorkspacePreferences();
  const [draft, setDraft] = useState(source.preferences);
  const [baseline, setBaseline] = useState(source.preferences);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const guard = useUnsavedChanges(dirty);
  // Adopt remote preferences before commit only while the local draft is pristine.
  if (!dirty && baseline !== source.preferences) {
    setDraft(source.preferences);
    setBaseline(source.preferences);
  }
  const change = (patch: Partial<WorkspacePreferences>) => {
    setDraft((value) => ({ ...value, ...patch }));
    setSaved(false);
  };
  return (
    <form
      id="service-appearance"
      className={formStyles.section}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setSaved(false);
        setError("");
        void source
          .save(draft)
          .then(() => {
            setBaseline(draft);
            guard.markSaved();
            setSaved(true);
          })
          .catch(() => setError(tr("saveFailed")))
          .finally(() => setBusy(false));
      }}
    >
      <h2 className="text-base font-semibold">{tr("title")}</h2>
      <p className="text-sm text-text-secondary">{tr("description")}</p>
      {(error || source.syncError) && (
        <p role="alert" className="text-red-300">
          {error || tr("saveFailed")}
        </p>
      )}
      {saved && (
        <p role="status" className="text-emerald-300">
          {tr("saved")}
        </p>
      )}
      <fieldset disabled={busy || source.loading} className="space-y-4">
        <label className="block space-y-2">
          <span>{t("services.workspace.appearance.navigation")}</span>
          <select
            className={formStyles.input}
            value={draft.navigation}
            onChange={(event) =>
              change({ navigation: event.target.value as "side" | "top" })
            }
          >
            <option value="side">
              {t("services.workspace.appearance.side")}
            </option>
            <option value="top">
              {t("services.workspace.appearance.top")}
            </option>
          </select>
        </label>
        {(
          [
            "showResources",
            "compact",
            "advanced",
            "autoScroll",
            "wrapLines",
            "timestamps",
          ] as const
        ).map((key) => (
          <label
            key={key}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span>{t(preferenceLabels[key])}</span>
            <input
              type="checkbox"
              checked={draft[key]}
              onChange={(event) => change({ [key]: event.target.checked })}
            />
          </label>
        ))}
        <label className="block space-y-2">
          <span>{tr("fontSize")}</span>
          <select
            value={draft.fontSize}
            onChange={(event) =>
              change({ fontSize: Number(event.target.value) as 12 | 14 | 16 })
            }
            className={formStyles.input}
          >
            {[12, 14, 16].map((size) => (
              <option key={size} value={size}>
                {t("services.appearanceProfile.fontSizeValue", { size })}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button className={formStyles.primary}>
            {busy ? t("common.loading") : t("common.save")}
          </button>
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2"
            onClick={() =>
              guard.requestAction(() => {
                setDraft(defaultWorkspacePreferences);
                setSaved(false);
              })
            }
          >
            {t("services.workspace.appearance.reset")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
