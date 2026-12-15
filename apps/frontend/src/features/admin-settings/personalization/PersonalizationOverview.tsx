import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Paintbrush, Palette, UserRound } from "lucide-react";
import { usePanelBranding } from "@/shared/branding/branding";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import {
  brandingSettingsPath,
  themeSettingsPath,
} from "../config/settingsNavigation";
export function PersonalizationOverview() {
  const { t } = useTranslation();
  const branding = usePanelBranding();
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold">
          {t("adminSettings.personalization.title")}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
          {t("adminSettings.personalization.description")}
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <article className="flex flex-col gap-5 rounded-2xl border border-border-subtle bg-surface p-6">
          <div className="flex items-center gap-3">
            <Paintbrush className="text-primary" aria-hidden="true" />
            <h3 className="text-xl font-semibold">
              {t("adminSettings.branding.title")}
            </h3>
          </div>
          <div className="flex min-h-24 items-center gap-4 rounded-xl border border-border-subtle bg-background p-4">
            <BrandMark decorative className="size-14" />
            <p className="min-w-0 break-words text-lg font-semibold">
              {branding.panelName}
            </p>
          </div>
          <p className="text-sm leading-6 text-text-secondary">
            {t("adminSettings.personalization.brandingHelp")}
          </p>
          <Link
            to={brandingSettingsPath}
            className="mt-auto inline-flex items-center justify-center gap-2 self-start rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
          >
            {t("adminSettings.personalization.configure")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </article>
        <article className="flex flex-col gap-5 rounded-2xl border border-border-subtle bg-surface p-6">
          <div className="flex items-center gap-3">
            <Palette className="text-primary" aria-hidden="true" />
            <h3 className="text-xl font-semibold">{t("appearance.themes")}</h3>
          </div>
          <div
            className="flex min-h-24 items-center gap-3 rounded-xl border border-border-subtle bg-background p-4"
            aria-hidden="true"
          >
            {[
              "bg-background",
              "bg-surface-elevated",
              "bg-primary",
              "bg-accent",
              "bg-status-success",
            ].map((color) => (
              <span
                key={color}
                className={`size-10 rounded-full border border-border-subtle ${color}`}
              />
            ))}
          </div>
          <p className="text-sm leading-6 text-text-secondary">
            {t("adminSettings.personalization.themesHelp")}
          </p>
          <Link
            to={themeSettingsPath}
            className="mt-auto inline-flex items-center justify-center gap-2 self-start rounded-xl border border-border-subtle px-5 py-3 text-sm font-semibold hover:border-primary"
          >
            {t("adminSettings.personalization.manageThemes")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </article>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-4 text-sm">
        <p className="max-w-3xl leading-6 text-text-secondary">
          {t("adminSettings.personalization.userHelp")}
        </p>
        <Link
          to="/settings?tab=appearance"
          className="inline-flex items-center gap-2 font-medium text-primary"
        >
          <UserRound size={16} aria-hidden="true" />
          {t("adminSettings.personalization.myAppearance")}
        </Link>
      </div>
    </section>
  );
}
