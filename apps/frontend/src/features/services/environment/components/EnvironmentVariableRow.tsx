import { useState } from "react";
import { Eye, EyeOff, RotateCcw, Trash2, ArrowDownToLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type { EnvironmentVariable } from "../types";

export function EnvironmentVariableRow({
  variable,
  stored,
  configured,
  fileValue,
  draft,
  changed,
  editable,
  onChange,
  onRemove,
  onReset,
}: {
  variable: EnvironmentVariable;
  stored: boolean;
  configured: boolean;
  fileValue?: string;
  draft?: string | null;
  changed: boolean;
  editable: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const privateSecrets = usePrivateValue("secret");
  const [revealed, setRevealed] = useState(false);
  const value = changed ? (draft ?? "") : stored ? "" : (fileValue ?? "");
  const source =
    stored && fileValue !== undefined
      ? "both"
      : stored
        ? "panel"
        : fileValue !== undefined
          ? "file"
          : "unset";
  const status = changed
    ? draft === null
      ? "removing"
      : "modified"
    : variable.required && !configured
      ? "missing"
      : stored
        ? "stored"
        : fileValue !== undefined
          ? "fileOnly"
          : "unset";
  return (
    <div
      data-environment-row={variable.name}
      className="grid gap-3 border-t border-border-subtle p-4 lg:grid-cols-[minmax(160px,0.8fr)_minmax(0,1.5fr)_minmax(160px,0.8fr)] lg:items-center"
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-1">
          <label
            htmlFor={`env-${variable.name}`}
            className="break-all font-mono text-sm font-semibold"
          >
            {variable.name}
          </label>
          <InfoTip
            label={t("services.environment.variableInfo", {
              name: variable.name,
            })}
          >
            {t(
              variable.origin === "custom"
                ? "services.environment.customHelp"
                : "services.environment.eggHelp",
            )}
            {variable.required && (
              <> {t("services.environment.requiredHelp")}</>
            )}
          </InfoTip>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded-md bg-primary/10 px-2 py-1 text-primary">
            {t(`services.environment.sources.${source}`)}
          </span>
          {variable.required && (
            <span className="rounded-md bg-amber-400/10 px-2 py-1 text-amber-300">
              {t("services.environment.required")}
            </span>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex gap-2">
          <input
            id={`env-${variable.name}`}
            aria-label={variable.name}
            autoComplete="off"
            spellCheck={false}
            disabled={!editable || draft === null}
            type={
              privateSecrets || (variable.secret && !revealed)
                ? "password"
                : "text"
            }
            value={value}
            placeholder={t(
              stored && !changed
                ? "services.environment.savedPlaceholder"
                : "services.environment.valuePlaceholder",
            )}
            maxLength={8192}
            onChange={(event) => onChange(event.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-border-subtle bg-background px-3 py-2.5 text-sm disabled:opacity-50"
          />
          {value !== "" && variable.secret && (
            <button
              type="button"
              disabled={privateSecrets}
              aria-label={t(
                revealed && !privateSecrets
                  ? "services.environment.hideValue"
                  : "services.environment.showValue",
                { name: variable.name },
              )}
              title={
                privateSecrets ? t("Navbar.Privacy.revealBlocked") : undefined
              }
              onClick={() => setRevealed((previous) => !previous)}
              className="rounded-lg border border-border-subtle p-2 text-text-secondary disabled:opacity-40"
            >
              {revealed && !privateSecrets ? (
                <EyeOff size={17} />
              ) : (
                <Eye size={17} />
              )}
            </button>
          )}
        </div>
        <p
          role={changed ? "status" : undefined}
          className={`mt-1.5 text-xs ${status === "missing" || changed ? "text-amber-300" : "text-text-secondary"}`}
        >
          {t(`services.environment.status.${status}`)}
        </p>
        {!editable && (
          <p className="mt-1 text-xs text-amber-300">
            {t("services.envFile.reserved")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {changed ? (
          <button
            type="button"
            onClick={onReset}
            aria-label={t("services.environment.undoVariable", {
              name: variable.name,
            })}
            className="rounded-lg border border-border-subtle p-2.5"
          >
            <RotateCcw size={16} />
          </button>
        ) : stored ? (
          <button
            type="button"
            disabled={!editable}
            onClick={onRemove}
            aria-label={t("services.environment.removeVariable", {
              name: variable.name,
            })}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-300 disabled:opacity-40"
          >
            <Trash2 size={14} />
            {t("services.environment.removePanel")}
          </button>
        ) : (
          fileValue !== undefined && (
            <button
              type="button"
              disabled={!editable}
              onClick={() => onChange(fileValue)}
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs disabled:opacity-40"
            >
              <ArrowDownToLine size={14} />
              {t("services.environment.useFileValue")}
            </button>
          )
        )}
      </div>
    </div>
  );
}
