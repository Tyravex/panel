import { useTranslation } from "react-i18next";
import {
  panelFooterLinkKinds,
  type PanelFooterLink,
  type PanelFooterLinkKind,
} from "@shared/types";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { RotateCcw } from "lucide-react";
export function BrandingFooterSettings({
  links,
  disabled,
  onChange,
  onRestore,
  embedded = false,
}: {
  links: PanelFooterLink[];
  disabled: boolean;
  onChange: (kind: PanelFooterLinkKind, url: string) => void;
  onRestore: () => void;
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={
        embedded
          ? "space-y-4"
          : "space-y-4 rounded-2xl border border-border-subtle p-5"
      }
    >
      {!embedded && (
        <h3 className="flex items-center gap-2 font-semibold">
          {t("adminSettings.branding.footerTitle")}
          <InfoTip label={t("adminSettings.branding.footerInfo")}>
            {t("adminSettings.branding.footerHelp")}
          </InfoTip>
        </h3>
      )}
      {panelFooterLinkKinds.map((kind) => (
        <label key={kind} className="block space-y-2 text-sm">
          <span>{t(`adminSettings.branding.footerLabels.${kind}`)}</span>
          <input
            inputMode="url"
            maxLength={2048}
            value={links.find((link) => link.kind === kind)?.url ?? ""}
            disabled={disabled}
            onChange={(event) => onChange(kind, event.target.value)}
            placeholder="https://…"
            className="w-full rounded-xl border border-border-subtle bg-background px-4 py-3 disabled:opacity-50"
          />
        </label>
      ))}
      <p className="text-xs leading-5 text-text-secondary">
        {t("adminSettings.branding.footerHelp")}
      </p>
      <button
        type="button"
        disabled={disabled}
        onClick={onRestore}
        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/20 disabled:opacity-40"
      >
        <RotateCcw size={15} aria-hidden="true" />
        {t("adminSettings.branding.restoreFooterLinks")}
      </button>
    </div>
  );
}
