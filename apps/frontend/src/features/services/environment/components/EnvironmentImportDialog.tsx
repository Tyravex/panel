import { useState } from "react";
import { FileUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Modal } from "@/shared/ui/dialog/Modal";
import { parseEnvironmentFile } from "../parseEnvironmentFile";
import { environmentKeyEditable } from "../environmentKeys";
import type { EnvironmentDraft } from "../lib/environmentDraft";

export function EnvironmentImportDialog({
  initial,
  declared,
  stored,
  changed,
  onApply,
  onClose,
}: {
  initial?: Record<string, string>;
  declared: ReadonlySet<string>;
  stored: string[];
  changed: string[];
  onApply: (changes: EnvironmentDraft) => boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<Record<string, string> | null>(
    initial ?? null,
  );
  const defaultSelection = (values: Record<string, string>) =>
    Object.keys(values).filter(
      (name) =>
        environmentKeyEditable(name, declared) &&
        !stored.includes(name) &&
        !changed.includes(name),
    );
  const [selected, setSelected] = useState<string[]>(
    initial ? defaultSelection(initial) : [],
  );
  const [error, setError] = useState(""),
    [filename, setFilename] = useState(initial ? ".env" : ""),
    [reading, setReading] = useState(false);
  return (
    <Modal
      open
      title={t("services.environment.importTitle")}
      description={t("services.environment.importHelp")}
      busy={reading}
      onClose={onClose}
    >
      <div className="space-y-4">
        {!initial && (
          <label className="relative flex cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-6 text-sm focus-within:ring-2 focus-within:ring-primary">
            <FileUp size={22} />
            <span>{t("services.environment.chooseFile")}</span>
            <input
              type="file"
              accept=".env,text/plain"
              disabled={reading}
              aria-label={t("services.live.importEnv")}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setEntries(null);
                setSelected([]);
                setError("");
                setFilename(file.name);
                if (file.size > 65536) {
                  setError("limit");
                  return;
                }
                setReading(true);
                void file
                  .text()
                  .then((text) => {
                    const parsed = parseEnvironmentFile(text);
                    setEntries(parsed);
                    setSelected(defaultSelection(parsed));
                  })
                  .catch((cause) =>
                    setError(
                      cause instanceof Error &&
                        cause.message === "DUPLICATE_ENV_KEY"
                        ? "duplicateFile"
                        : "invalidFile",
                    ),
                  )
                  .finally(() => setReading(false));
              }}
            />
          </label>
        )}
        {reading && <p role="status">{t("common.loading")}</p>}
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {t(`services.environment.errors.${error}`)}
          </p>
        )}
        {entries && (
          <>
            <p className="break-all text-sm text-text-secondary">
              {filename} ·{" "}
              {t("services.environment.selected", { count: selected.length })}
            </p>
            <div className="max-h-80 overflow-auto rounded-xl border border-border-subtle">
              {Object.keys(entries).map((name) => {
                const editable = environmentKeyEditable(name, declared);
                const reason = !editable
                  ? "reservedImport"
                  : changed.includes(name)
                    ? "replaceDraft"
                    : stored.includes(name)
                      ? "replacePanel"
                      : "newVariable";
                return (
                  <label
                    key={name}
                    className="flex items-center gap-3 border-b border-border-subtle p-3 last:border-b-0"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(name)}
                      disabled={!editable}
                      onChange={(event) =>
                        setSelected((previous) =>
                          event.target.checked
                            ? [...previous, name]
                            : previous.filter((key) => key !== name),
                        )
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-all font-mono text-sm">
                        {name}
                      </span>
                      <span
                        className={`text-xs ${editable ? "text-text-secondary" : "text-amber-300"}`}
                      >
                        {t(`services.environment.${reason}`)}
                      </span>
                    </span>
                    <span
                      aria-label={t("services.environment.maskedValue")}
                      className="text-xs text-text-secondary"
                    >
                      ••••••••
                    </span>
                  </label>
                );
              })}
            </div>
          </>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={reading}
            onClick={onClose}
            className="rounded-xl border border-border-subtle px-4 py-2"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={reading || !entries || !selected.length}
            onClick={() => {
              if (
                entries &&
                onApply(
                  Object.fromEntries(
                    selected.map((name) => [name, entries[name]]),
                  ),
                )
              )
                onClose();
              else setError("limit");
            }}
            className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {t("services.environment.stageSelected")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
