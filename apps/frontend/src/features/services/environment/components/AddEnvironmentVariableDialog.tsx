import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApplicationEnvironmentKey } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import type { EnvironmentDraft } from "../lib/environmentDraft";

export function AddEnvironmentVariableDialog({
  names,
  onAdd,
  onClose,
}: {
  names: string[];
  onAdd: (changes: EnvironmentDraft) => boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(""),
    [value, setValue] = useState(""),
    [error, setError] = useState("");
  const guard = useUnsavedChanges(!!name || !!value);
  const close = () => {
    if (name || value) guard.requestAction(onClose);
    else onClose();
  };
  return (
    <Modal
      open
      title={t("services.live.addVariable")}
      description={t("services.environment.customHelp")}
      onClose={close}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const key = name.trim();
          if (!isApplicationEnvironmentKey(key)) {
            setError("name");
            return;
          }
          if (names.includes(key)) {
            setError("duplicate");
            return;
          }
          if (
            /[\r\n\0]/.test(value) ||
            new TextEncoder().encode(value).length > 8192
          ) {
            setError("invalidValue");
            return;
          }
          if (onAdd({ [key]: value })) {
            guard.markSaved();
            onClose();
          } else setError("limit");
        }}
      >
        <label className="block space-y-2 text-sm">
          <span>{t("services.live.variableName")}</span>
          <input
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            value={name}
            placeholder="BOT_MODE"
            onChange={(event) => setName(event.target.value.toUpperCase())}
            className="w-full rounded-xl border border-border-subtle bg-surface px-3 py-2.5 font-mono"
          />
        </label>
        <label className="block space-y-2 text-sm">
          <span>{t("services.environment.value")}</span>
          <input
            type="password"
            autoComplete="new-password"
            value={value}
            maxLength={8192}
            onChange={(event) => setValue(event.target.value)}
            className="w-full rounded-xl border border-border-subtle bg-surface px-3 py-2.5"
          />
        </label>
        <p className="text-xs text-text-secondary">
          {t("services.environment.newHelp")}
        </p>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {t(`services.environment.errors.${error}`)}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-border-subtle px-4 py-2"
          >
            {t("common.cancel")}
          </button>
          <button
            disabled={!name.trim()}
            className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {t("services.environment.addToDraft")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
