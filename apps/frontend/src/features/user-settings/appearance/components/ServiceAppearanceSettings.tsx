import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  useWorkspacePreferences,
  defaultWorkspacePreferences,
  type WorkspacePreferences,
} from "@/features/services/workspace/preferences/useWorkspacePreferences";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";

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
  useEffect(() => {
    if (!dirty) {
      setDraft(source.preferences);
      setBaseline(source.preferences);
    }
  }, [source.preferences, dirty]);
  const change = (patch: Partial<WorkspacePreferences>) => {
    setDraft((value) => ({ ...value, ...patch }));
    setSaved(false);
  };
  return (
    <form
      id="service-appearance"
      className="scroll-mt-6 space-y-5 rounded-2xl border border-border-subtle bg-surface p-5"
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
      <h2 className="text-xl font-semibold">{tr("title")}</h2>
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
            className="w-full rounded-xl border border-border-subtle bg-surface p-3"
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
            <span>
              {t(preferenceLabels[key])}
            </span>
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
            className="w-full rounded-xl border border-border-subtle bg-surface p-3"
          >
            {[12, 14, 16].map((size) => (
              <option key={size} value={size}>
                {t("services.appearanceProfile.fontSizeValue", { size })}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-3">
          <button className="rounded-xl bg-primary px-4 py-2 text-white">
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
