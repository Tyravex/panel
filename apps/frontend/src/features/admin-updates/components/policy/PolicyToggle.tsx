import { useId } from "react";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function PolicyToggle({
  field,
  checked,
  disabled,
  unavailable,
  onChange,
}: {
  field: string;
  checked: boolean;
  disabled: boolean;
  unavailable?: string;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation(),
    id = useId();
  return (
    <div className="space-y-2 rounded-xl border border-border-subtle bg-background/40 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <label htmlFor={id} className="cursor-pointer text-sm font-medium">
            {t(`panelUpdates.fields.${field}`)}
          </label>
          <InfoTip label={t(`panelUpdates.fields.${field}`)}>
            {t(`panelUpdates.help.${field}`)}
          </InfoTip>
        </div>
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input
            id={id}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            className="peer sr-only"
            aria-describedby={`${id}-help`}
          />
          <span className="h-6 w-11 rounded-full border border-border-subtle bg-text-secondary/30 transition peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:opacity-40 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
        </label>
      </div>
      <p id={`${id}-help`} className="text-xs leading-5 text-text-secondary">
        {t(`panelUpdates.help.${field}`)}
      </p>
      <p
        className={`text-xs font-medium ${unavailable ? "text-amber-300" : checked ? "text-emerald-400" : "text-rose-400"}`}
      >
        {unavailable ??
          t(checked ? "panelUpdates.enabled" : "panelUpdates.disabled")}
      </p>
    </div>
  );
}
