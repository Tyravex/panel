import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { DEFAULT_PANEL_NAME } from "@shared/types";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
interface Props {
  name: string;
  shortName: string;
  disabled: boolean;
  setName: (value: string) => void;
  setShortName: (value: string) => void;
}
export function BrandingNameFields({
  name,
  shortName,
  disabled,
  setName,
  setShortName,
}: Props) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`adminSettings.branding.${key}`);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="panel-brand-name" className="text-sm font-semibold">
              {tr("name")}
            </label>
            <InfoTip label={tr("nameInfo")}>{tr("attributionHelp")}</InfoTip>
          </div>
          <span
            className="text-xs tabular-nums text-text-secondary"
            aria-live="polite"
          >
            {name.length}/60
          </span>
        </div>
        <input
          id="panel-brand-name"
          maxLength={60}
          value={name}
          disabled={disabled}
          onChange={(event) => setName(event.target.value)}
          aria-describedby="panel-brand-name-help"
          className="w-full rounded-xl border border-border-subtle bg-background px-4 py-3 disabled:opacity-50"
        />
        <p
          id="panel-brand-name-help"
          className="text-xs leading-5 text-text-secondary"
        >
          {tr("nameHelp")}
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setName(DEFAULT_PANEL_NAME)}
          className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
        >
          <RotateCcw size={15} aria-hidden="true" />
          {tr("restoreName")}
        </button>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="panel-brand-short-name"
              className="text-sm font-semibold"
            >
              {tr("shortName")}
            </label>
            <InfoTip label={tr("shortNameInfo")}>{tr("shortNameTip")}</InfoTip>
          </div>
          <span
            className="text-xs tabular-nums text-text-secondary"
            aria-live="polite"
          >
            {shortName.length}/24
          </span>
        </div>
        <input
          id="panel-brand-short-name"
          maxLength={24}
          value={shortName}
          disabled={disabled}
          onChange={(event) => setShortName(event.target.value)}
          placeholder={name}
          aria-describedby="panel-brand-short-help"
          className="w-full rounded-xl border border-border-subtle bg-background px-4 py-3 disabled:opacity-50"
        />
        <p
          id="panel-brand-short-help"
          className="text-xs leading-5 text-text-secondary"
        >
          {tr("shortNameHelp")}
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setShortName(DEFAULT_PANEL_NAME)}
          className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/20 disabled:opacity-40"
        >
          <RotateCcw size={15} aria-hidden="true" />
          {tr("restoreShortName")}
        </button>
      </div>
    </div>
  );
}
