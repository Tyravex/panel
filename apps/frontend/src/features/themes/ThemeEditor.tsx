import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { colorKeys, type PanelTheme } from "./theme";
import { ThemePreview } from "./ThemePreview";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function ThemeEditor({
  theme,
  clone,
  canEdit,
  onSaved,
  onCancel,
}: {
  theme: PanelTheme;
  clone: boolean;
  canEdit: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState({
    ...theme,
    name: clone ? `${theme.name} — ${t("appearance.copy")}` : theme.name,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const guard = useUnsavedChanges(changed);
  const editable = clone || theme.source === "CUSTOM";
  return (
    <form
      className="grid gap-6 rounded-2xl border border-border-subtle bg-surface p-5 lg:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const body = {
          name: draft.name,
          description: draft.description ?? "",
          tokens: draft.tokens,
          isEnabled: draft.isEnabled,
          userSelectable: draft.userSelectable,
          ...(!clone ? { version: theme.version } : {}),
        };
        void (
          clone
            ? api.post("/admin/themes", body)
            : api.patch(`/admin/themes/${encodeURIComponent(theme.id)}`, body)
        )
          .then(() => {
            guard.markSaved();
            setChanged(false);
            onSaved();
          })
          .catch((reason) => setError(getApiErrorMessage(reason)))
          .finally(() => setBusy(false));
      }}
    >
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">{t("appearance.editTheme")}</h2>
        <fieldset disabled={busy || !canEdit} className="space-y-4">
          <label className="block">
            {t("appearance.name")}
            <input
              required
              maxLength={100}
              value={draft.name}
              onChange={(e) => {
                setChanged(true);
                setDraft({ ...draft, name: e.target.value });
              }}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
          <label className="block">
            {t("appearance.description")}
            <textarea
              maxLength={500}
              value={draft.description ?? ""}
              onChange={(e) => {
                setChanged(true);
                setDraft({ ...draft, description: e.target.value });
              }}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {colorKeys.map((key) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>{t(`appearance.colors.${key}`)}</span>
                <input
                  aria-label={t(`appearance.colors.${key}`)}
                  type="color"
                  disabled={!editable}
                  value={draft.tokens[key]}
                  onChange={(e) => {
                    setChanged(true);
                    setDraft({
                      ...draft,
                      tokens: { ...draft.tokens, [key]: e.target.value },
                    });
                  }}
                />
              </label>
            ))}
          </div>
          <label className="block">
            {t("appearance.radius")}: {draft.tokens.radius}px
            <input
              type="range"
              className="mt-2 w-full"
              min={0}
              max={24}
              disabled={!editable}
              value={draft.tokens.radius}
              onChange={(e) => {
                setChanged(true);
                setDraft({
                  ...draft,
                  tokens: { ...draft.tokens, radius: Number(e.target.value) },
                });
              }}
            />
          </label>
          {!editable && (
            <p className="text-sm text-text-secondary">
              {t("appearance.cloneHint")}
            </p>
          )}
          {(["isEnabled", "userSelectable"] as const).map((key) => (
            <div key={key} className="flex items-center gap-2">
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => {
                    setChanged(true);
                    setDraft({ ...draft, [key]: e.target.checked });
                  }}
                />
                {t(`appearance.${key}`)}
              </label>
              <InfoTip label={t(`appearance.${key}Info`)}>
                {t(`appearance.${key}Help`)}
              </InfoTip>
            </div>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="text-status-danger">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <button
            disabled={busy || !canEdit}
            className="rounded-xl bg-primary px-4 py-2 text-background"
          >
            {busy ? t("common.loading") : t("appearance.save")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => guard.requestAction(onCancel)}
            className="rounded-xl border border-border-subtle px-4 py-2"
          >
            {t("appearance.cancel")}
          </button>
        </div>
      </div>
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{t("appearance.preview")}</p>
        <ThemePreview tokens={draft.tokens} />
        <p className="text-sm text-text-secondary">
          {t("appearance.previewHint")}
        </p>
      </div>
    </form>
  );
}
