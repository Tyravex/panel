import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DEFAULT_PANEL_NAME, type PanelFooterLink } from "@shared/types";
import { PoweredByTyravex } from "@/shared/ui/PoweredByTyravex";
import { PanelFooterLinks } from "@/shared/ui/PanelFooterLinks";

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
  const [view, setView] = useState<"menu" | "login" | "footer">("login");
  const panelName = name.trim() || DEFAULT_PANEL_NAME;
  const customName =
    panelName.toLowerCase() !== DEFAULT_PANEL_NAME.toLowerCase();
  const mark = (
    <img
      src={icon ?? "/branding/tyravex-symbol.png"}
      alt=""
      className="size-10 shrink-0 object-contain"
    />
  );
  const footer = (
    <div className="flex flex-col items-center gap-3 border-t border-border-subtle bg-surface/90 p-5 text-xs text-text-secondary">
      <PanelFooterLinks links={footerLinks} preview />
      <span>
        {t("adminSettings.branding.copyright", {
          year: new Date().getFullYear(),
          name: panelName,
        })}
      </span>
      <PoweredByTyravex visible={customName} />
    </div>
  );
  return (
    <section
      aria-label={t("adminSettings.branding.preview")}
      className="overflow-hidden rounded-2xl border border-border-subtle bg-background"
    >
      <div className="space-y-3 border-b border-border-subtle bg-surface px-5 py-4">
        <h3 className="font-semibold">{t("adminSettings.branding.preview")}</h3>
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
        <div className="flex min-h-[460px] justify-center bg-background p-5">
          <div className="w-64 shrink-0 rounded-xl border border-border-subtle bg-surface px-4 py-4">
            <div
              className="flex min-w-0 items-center gap-3 px-3 pb-4"
              title={panelName}
            >
              {logo ? (
                <img
                  src={logo}
                  alt={panelName}
                  className="h-10 max-w-full object-contain"
                />
              ) : (
                <>
                  {mark}
                  <span className="min-w-0 truncate text-xl font-bold tracking-tight">
                    {shortName?.trim() || panelName}
                  </span>
                </>
              )}
            </div>
            <div className="space-y-3 border-t border-border-subtle pt-4">
              <p className="rounded-xl bg-primary/10 px-3 py-3 text-sm text-primary">
                {t("navigation.overview")}
              </p>
              <p className="px-3 py-2 text-sm text-text-secondary">
                {t("navigation.services")}
              </p>
              <p className="px-3 py-2 text-sm text-text-secondary">
                {t("navigation.settings")}
              </p>
            </div>
          </div>
        </div>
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
