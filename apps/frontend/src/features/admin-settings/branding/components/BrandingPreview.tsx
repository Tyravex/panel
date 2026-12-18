import { useState } from "react";
import { Eye } from "lucide-react";
import { BrandingMenuPreview } from "./BrandingMenuPreview";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_PANEL_NAME,
  DEFAULT_PANEL_BRANDING,
  type PanelFooterLink,
} from "@shared/types";
import { FooterContent } from "@/shared/ui/footer";

interface Props {
  name: string;
  shortName?: string;
  logo: string | null;
  icon: string | null;
  background?: string | null;
  dim?: number;
  footerLinks?: PanelFooterLink[];
}
export function BrandingPreview({
  name,
  shortName,
  logo,
  icon,
  background,
  dim = 65,
  footerLinks = [],
}: Props) {
  const { t } = useTranslation();
  const [view, setView] = useState<"menu" | "login" | "footer">("menu");
  const panelName = name.trim() || DEFAULT_PANEL_NAME;
  const mark = (
    <img
      src={icon ?? "/branding/tyravex-symbol.png"}
      alt=""
      className="size-10 shrink-0 object-contain"
    />
  );
  const footer = (
    <div className="flex flex-col items-center gap-3 border-t border-border-subtle bg-surface/90 p-5 text-xs text-text-secondary">
      <FooterContent
        branding={{
          ...DEFAULT_PANEL_BRANDING,
          panelName,
          shortName: shortName ?? null,
          logoUrl: logo,
          iconUrl: icon,
          loginBackgroundUrl: background ?? null,
          footerLinks,
        }}
        preview
      />
    </div>
  );
  return (
    <section
      aria-label={t("adminSettings.branding.preview")}
      className="overflow-hidden rounded-2xl border border-border-subtle bg-background"
    >
      <div className="space-y-3 border-b border-border-subtle bg-surface px-5 py-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Eye size={18} aria-hidden="true" className="text-primary" />
          {t("adminSettings.branding.preview")}
        </h3>
        <div
          className="flex gap-2"
          role="group"
          aria-label={t("adminSettings.branding.previewNavigation")}
        >
          {(["menu", "login", "footer"] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              aria-pressed={view === tab}
              onClick={() => setView(tab)}
              className={
                view === tab
                  ? "rounded-lg bg-primary/15 px-3 py-2 text-sm font-medium text-primary"
                  : "rounded-lg px-3 py-2 text-sm text-text-secondary hover:bg-primary/5"
              }
            >
              {t("adminSettings.branding.previewViews." + tab)}
            </button>
          ))}
        </div>
      </div>
      {view === "menu" ? (
        <BrandingMenuPreview
          name={panelName}
          shortName={shortName}
          logo={logo}
          icon={icon}
        />
      ) : view === "login" ? (
        <div
          className="relative overflow-hidden bg-cover bg-center"
          style={
            background
              ? { backgroundImage: 'url("' + background + '")' }
              : undefined
          }
        >
          {background && (
            <div
              className="absolute inset-0 bg-black"
              style={{ opacity: dim / 100 }}
            />
          )}
          <div className="relative flex min-h-[460px] flex-col items-center justify-center space-y-5 p-7 text-center">
            <div className="flex justify-center">
              {logo ? (
                <img
                  src={logo}
                  alt=""
                  className="h-20 max-w-full object-contain"
                />
              ) : (
                mark
              )}
            </div>
            <p className="max-w-full break-words text-2xl font-semibold">
              {panelName}
            </p>
            <div className="w-full max-w-80 space-y-4 rounded-2xl border border-border-subtle bg-surface/95 p-6">
              <p className="font-semibold">{t("auth.login.title")}</p>
              <div className="h-11 rounded-lg border border-border-subtle bg-background" />
              <div className="h-11 rounded-lg border border-border-subtle bg-background" />
              <div className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white">
                {t("auth.login.submit")}
              </div>
            </div>
          </div>
          {footer}
        </div>
      ) : (
        <div className="flex min-h-[460px] flex-col justify-end">
          <div className="p-8 text-center text-sm text-text-secondary">
            {t("adminSettings.branding.footerPreviewHelp")}
          </div>
          {footer}
        </div>
      )}
      <p className="border-t border-border-subtle px-5 py-4 text-xs leading-5 text-text-secondary">
        {t("adminSettings.branding.previewHelp")}
      </p>
    </section>
  );
}
