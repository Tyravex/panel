import { ArrowUpRight, Palette, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { themeSettingsPath } from "../config/settingsNavigation";
import { BrandingSection } from "../branding/components/BrandingSection";
import { formStyles } from "@/shared/ui/form/styles";

export function PersonalizationThemesCard() {
  const { t } = useTranslation();
  return (
    <BrandingSection
      title={t("appearance.themes")}
      description={t("adminSettings.personalization.themesHelp")}
      icon={Palette}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" aria-hidden="true">
          {[
            "bg-background",
            "bg-surface-elevated",
            "bg-primary",
            "bg-accent",
            "bg-status-success",
          ].map((color) => (
            <span
              key={color}
              className={`size-6 rounded-full border border-border-subtle ${color}`}
            />
          ))}
        </div>
        <Link to={themeSettingsPath} className={formStyles.secondary}>
          {t("adminSettings.personalization.manageThemes")}
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <div className="border-t border-border-subtle pt-3 text-xs leading-5 text-text-secondary">
        <p>{t("adminSettings.personalization.userHelp")}</p>
        <Link
          to="/settings?tab=appearance"
          className="mt-2 inline-flex items-center gap-1.5 text-primary"
        >
          <UserRound size={14} aria-hidden="true" />
          {t("adminSettings.personalization.myAppearance")}
        </Link>
      </div>
    </BrandingSection>
  );
}
