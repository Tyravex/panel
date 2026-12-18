import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { BrandingImagePicker } from "./BrandingImagePicker";
interface Props {
  choice: File | null | undefined;
  preview: string | null;
  dim: number;
  disabled: boolean;
  onSelect: (file: File | null) => void;
  onDimChange: (value: number) => void;
  embedded?: boolean;
}
export function BrandingBackgroundSettings({
  choice,
  preview,
  dim,
  disabled,
  onSelect,
  onDimChange,
  embedded = false,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      {embedded && (
        <p className="text-xs leading-5 text-text-secondary">
          {t("adminSettings.branding.backgroundHelp")}
        </p>
      )}
      <BrandingImagePicker
        showHeading={!embedded}
        kind="background"
        choice={choice}
        preview={preview}
        disabled={disabled}
        onSelect={onSelect}
      />
      <div className="space-y-3 rounded-xl border border-border-subtle p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="login-background-dim"
              className="text-sm font-medium"
            >
              {t("adminSettings.branding.dim")}
            </label>
            <InfoTip label={t("adminSettings.branding.dimInfo")}>
              {t("adminSettings.branding.dimHelp")}
            </InfoTip>
          </div>
          <span className="text-sm tabular-nums">{dim}%</span>
        </div>
        <input
          id="login-background-dim"
          type="range"
          min={0}
          max={90}
          value={dim}
          disabled={disabled || !preview}
          onChange={(event) => onDimChange(Number(event.target.value))}
          className="w-full accent-primary disabled:opacity-40"
        />
        <p className="text-xs leading-5 text-text-secondary">
          {t("adminSettings.branding.dimHelp")}
        </p>
      </div>
    </div>
  );
}
