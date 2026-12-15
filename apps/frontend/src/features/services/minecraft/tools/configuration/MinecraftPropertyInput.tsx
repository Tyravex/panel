import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { MinecraftPropertyField } from "@shared/types";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";

export function MinecraftPropertyInput({
  field,
  value,
  disabled,
  onChange,
}: {
  field: MinecraftPropertyField;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation(),
    id = useId();
  const label = t(`services.minecraftTools.fields.${field.key}`, {
    defaultValue: field.key,
  });
  const description = t(`services.minecraftTools.fieldHelp.${field.key}`, {
    defaultValue: field.key,
  });
  const info = (
    <InfoTip label={t("services.minecraftTools.fieldInfo", { field: label })}>
      <span className="block">{description}</span>
      <code className="mt-2 block break-all text-primary">{field.key}</code>
    </InfoTip>
  );
  if (field.type === "boolean")
    return (
      <div className="flex items-start gap-3 rounded-xl border border-border-subtle p-4">
        <label
          htmlFor={id}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
        >
          <input
            id={id}
            type="checkbox"
            disabled={disabled}
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-help`}
            className="mt-0.5 size-5 shrink-0 accent-primary"
            checked={value === "true"}
            onChange={(event) => onChange(String(event.target.checked))}
          />
          <span className="min-w-0">
            <span id={`${id}-label`} className="block text-sm font-semibold">
              {label}
            </span>
            <span
              id={`${id}-help`}
              className="mt-1 block text-xs leading-5 text-text-secondary"
            >
              {description}
            </span>
          </span>
        </label>
        {info}
      </div>
    );
  return (
    <div className={field.key === "motd" ? "sm:col-span-2" : ""}>
      <div className="flex items-center justify-between gap-2 text-sm font-semibold">
        <label htmlFor={id}>{label}</label>
        {info}
      </div>
      {field.type === "select" ? (
        <select
          id={id}
          disabled={disabled}
          className="mc-input mt-2 w-full"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {t(`services.minecraftTools.options.${option}`, {
                defaultValue: option,
              })}
            </option>
          ))}
        </select>
      ) : field.key === "motd" ? (
        <textarea
          id={id}
          disabled={disabled}
          rows={2}
          className="mc-input mt-2 w-full"
          maxLength={field.maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          disabled={disabled}
          className="mc-input mt-2 w-full"
          type={field.type === "integer" ? "number" : "text"}
          min={field.min ?? 0}
          max={field.max}
          maxLength={field.maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
