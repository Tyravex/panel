import { useState } from "react";
import { FileDown, FileUp, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEnvironmentDraft } from "../hooks/useEnvironmentDraft";
import { environmentKeyEditable } from "../environmentKeys";
import { storedEnvironmentKeys } from "../lib/environmentDraft";
import { AddEnvironmentVariableDialog } from "./AddEnvironmentVariableDialog";
import { EnvironmentImportDialog } from "./EnvironmentImportDialog";
import { EnvironmentVariableRow } from "./EnvironmentVariableRow";

export function EnvironmentVariablesPanel({
  draft,
  locked,
}: {
  draft: ReturnType<typeof useEnvironmentDraft>;
  locked: boolean;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all");
  const [dialog, setDialog] = useState<"add" | "import" | "file" | null>(null);
  const { metadata, variables, values } = draft;
  const stored = storedEnvironmentKeys(metadata);
  const declared = new Set(
    variables.filter((v) => v.origin !== "custom").map((v) => v.name),
  );
  const fileValues = metadata?.fileValues ?? {};
  const visible = variables.filter(
    (v) =>
      v.name.toLowerCase().includes(search.toLowerCase().trim()) &&
      (filter === "all" ||
        (filter === "required" && v.required) ||
        (filter === "custom" && v.origin === "custom") ||
        (filter === "file" &&
          Object.prototype.hasOwnProperty.call(fileValues, v.name))),
  );
  const disabled = locked || draft.loading || draft.busy || !metadata;
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled) void draft.save();
        }}
      >
        <fieldset disabled={disabled}>
          <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
            <label className="flex min-w-48 flex-1 items-center gap-2 rounded-xl border border-border-subtle bg-background px-3 py-2.5">
              <Search size={16} className="shrink-0 text-text-secondary" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={t("services.environment.search")}
                placeholder={t("services.environment.search")}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
            <select
              aria-label={t("services.environment.filter")}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-xl border border-border-subtle bg-background px-3 py-2.5 text-sm"
            >
              {["all", "required", "custom", "file"].map((key) => (
                <option key={key} value={key}>
                  {t(`services.environment.filters.${key}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setDialog("import")}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2.5 text-sm"
            >
              <FileUp size={16} />
              {t("services.live.importEnv")}
            </button>
            <button
              type="button"
              onClick={() => setDialog("add")}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={16} />
              {t("services.live.addVariable")}
            </button>
          </div>
          {metadata?.fileStatus && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-background/40 px-4 py-3 text-xs text-text-secondary">
              <span>
                {t(`services.environment.fileStatus.${metadata.fileStatus}`)}
              </span>
              {metadata.fileStatus === "loaded" &&
                Object.keys(fileValues).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDialog("file")}
                    className="inline-flex items-center gap-1.5 text-primary"
                  >
                    <FileDown size={14} />
                    {t("services.environment.importFromFile")}
                  </button>
                )}
            </div>
          )}
          <div
            className="hidden grid-cols-[minmax(160px,0.8fr)_minmax(0,1.5fr)_minmax(160px,0.8fr)] gap-3 bg-background/30 px-4 py-2 text-xs font-semibold text-text-secondary lg:grid"
            aria-hidden="true"
          >
            <span>{t("services.live.variableName")}</span>
            <span>{t("services.environment.value")}</span>
            <span className="text-right">
              {t("services.environment.actions")}
            </span>
          </div>
          {visible.map((variable) => (
            <EnvironmentVariableRow
              key={variable.name}
              variable={variable}
              stored={stored.includes(variable.name)}
              configured={metadata?.configured.includes(variable.name) ?? false}
              fileValue={fileValues[variable.name]}
              changed={Object.prototype.hasOwnProperty.call(
                values,
                variable.name,
              )}
              draft={values[variable.name]}
              editable={environmentKeyEditable(variable.name, declared)}
              onChange={(value) => {
                if (value === "" && stored.includes(variable.name))
                  draft.reset(variable.name);
                else draft.stage({ [variable.name]: value });
              }}
              onRemove={() => draft.stage({ [variable.name]: null })}
              onReset={() => draft.reset(variable.name)}
            />
          ))}
          {!draft.loading && !visible.length && (
            <p className="px-4 py-10 text-center text-sm text-text-secondary">
              {t(
                variables.length
                  ? "services.environment.noResults"
                  : "services.installation.environment.empty",
              )}
            </p>
          )}
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-border-subtle bg-surface p-4 shadow-lg">
            <p
              role="status"
              className={`text-sm ${draft.dirty ? "text-amber-300" : "text-text-secondary"}`}
            >
              {t(
                draft.dirty
                  ? "services.environment.unsavedCount"
                  : "services.environment.noChanges",
                { count: draft.count },
              )}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!draft.dirty}
                onClick={draft.discard}
                className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
              >
                {t("common.cancel")}
              </button>
              <button
                disabled={!draft.dirty}
                className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {draft.busy ? t("common.loading") : t("common.save")}
              </button>
            </div>
          </div>
        </fieldset>
      </form>
      {dialog === "add" && !disabled && (
        <AddEnvironmentVariableDialog
          names={variables.map((v) => v.name)}
          onAdd={draft.stage}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog === "import" || dialog === "file") && !disabled && (
        <EnvironmentImportDialog
          initial={dialog === "file" ? fileValues : undefined}
          declared={declared}
          stored={stored}
          changed={Object.keys(values)}
          onApply={draft.stage}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
