import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Paintbrush, Palette, UserRound } from "lucide-react";
import { usePanelBranding } from "@/shared/branding/branding";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { formStyles } from "@/shared/ui/form/styles";
import { settingsStyles } from "../components/settingsStyles";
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
        <h2 className="text-lg font-semibold">
          {t("adminSettings.personalization.title")}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
          {t("adminSettings.personalization.description")}
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <article className={`flex flex-col gap-4 ${settingsStyles.card}`}>
          <div className="flex items-center gap-3">
            <Paintbrush className="text-primary" aria-hidden="true" />
            <h3 className={settingsStyles.title}>
              {t("adminSettings.branding.title")}
            </h3>
          </div>
          <div className="flex min-h-20 items-center gap-3 rounded-xl border border-border-subtle bg-background p-3">
            <BrandMark decorative className="size-12" />
            <p className="min-w-0 break-words text-lg font-semibold">
              {branding.panelName}
            </p>
          </div>
          <p className="text-sm leading-6 text-text-secondary">
            {t("adminSettings.personalization.brandingHelp")}
          </p>
          <Link
            to={brandingSettingsPath}
            className={`mt-auto self-start ${formStyles.primary}`}
          >
            {t("adminSettings.personalization.configure")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </article>
        <article className={`flex flex-col gap-4 ${settingsStyles.card}`}>
          <div className="flex items-center gap-3">
            <Palette className="text-primary" aria-hidden="true" />
            <h3 className={settingsStyles.title}>{t("appearance.themes")}</h3>
          </div>
          <div
            className="flex min-h-20 flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-background p-3"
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
                className={`size-8 rounded-full border border-border-subtle ${color}`}
              />
            ))}
          </div>
          <p className="text-sm leading-6 text-text-secondary">
            {t("adminSettings.personalization.themesHelp")}
          </p>
          <Link
            to={themeSettingsPath}
            className={`mt-auto self-start ${formStyles.secondary}`}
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
