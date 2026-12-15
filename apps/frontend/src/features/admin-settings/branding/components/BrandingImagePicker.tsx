import { ImagePlus, RotateCcw, Upload } from "lucide-react";
import { useId, useRef } from "react";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useTranslation } from "react-i18next";
import type { PanelBrandingAssetKind } from "@shared/types";

interface Props {
  kind: PanelBrandingAssetKind;
  choice: File | null | undefined;
  preview: string | null;
  disabled: boolean;
  onSelect: (file: File | null) => void;
}

export function BrandingImagePicker({
  kind,
  choice,
  preview,
  disabled,
  onSelect,
}: Props) {
  const { t } = useTranslation();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const tr = (key: string) => t(`adminSettings.branding.${key}`);
  return (
    <div className="space-y-3 rounded-2xl border border-border-subtle p-4">
      <div>
        <h3 className="flex items-center gap-2 font-semibold">
          {tr(kind)}
          <InfoTip label={tr(`${kind}Info`)}>{tr(`${kind}Help`)}</InfoTip>
        </h3>
        <p className="mt-1 text-xs leading-5 text-text-secondary">
          {tr(`${kind}Help`)}
        </p>
      </div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label={tr(`${kind}Picker`)}
        onClick={() => {
          if (!disabled) input.current?.click();
        }}
        onKeyDown={(event) => {
          if (
            !disabled &&
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            input.current?.click();
          }
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!disabled && event.dataTransfer.files.length === 1)
            onSelect(event.dataTransfer.files[0]);
        }}
        className={`flex min-h-36 items-center gap-4 rounded-xl border border-dashed border-border-subtle bg-background/60 p-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${disabled ? "opacity-50" : "cursor-pointer hover:border-primary hover:bg-primary/5"}`}
      >
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface ${kind === "icon" ? "size-20" : "h-20 w-32"}`}
        >
          {preview ? (
            <img
              src={preview}
              alt={tr(`${kind}Preview`)}
              className="size-full object-contain"
            />
          ) : (
            <ImagePlus
              className="size-7 text-text-secondary"
              aria-hidden="true"
            />
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <span
            className={`inline-flex items-center gap-2 text-sm font-medium text-primary ${disabled ? "opacity-40" : "cursor-pointer"}`}
          >
            <Upload size={15} aria-hidden="true" />
            {tr("chooseImage")}
          </span>
          <input
            id={inputId}
            ref={input}
            aria-label={tr("chooseImage")}
            tabIndex={-1}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={disabled}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onSelect(file);
              event.target.value = "";
            }}
          />
          <p
            className="truncate text-xs text-text-secondary"
            title={choice?.name}
          >
            {choice?.name ??
              tr(choice === null ? "defaultPending" : "dropImage")}
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled || choice === null}
        onClick={() => onSelect(null)}
        className="inline-flex items-center gap-2 text-xs text-text-secondary hover:text-text-primary disabled:opacity-40"
      >
        <RotateCcw size={13} aria-hidden="true" />
        {tr("restoreImage")}
      </button>
    </div>
  );
}
