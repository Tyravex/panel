import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PanelFooterLink } from "@shared/types";
import { BrandingSection } from "./BrandingSection";

export function BrandingSummary({
  name,
  shortName,
  logo,
  icon,
  background,
  dim,
  links,
  dirty,
}: {
  name: string;
  shortName: string;
  logo: string | null;
  icon: string | null;
  background: string | null;
  dim: number;
  links: PanelFooterLink[];
  dirty: boolean;
}) {
  const { t } = useTranslation();
  const label = (key: string) =>
    t(`adminSettings.personalization.editor.${key}`);
  const asset = (value: string | null) => label(value ? "custom" : "default");
  const rows = [
    [t("adminSettings.branding.name"), name],
    [t("adminSettings.branding.shortName"), shortName.trim() || name],
    [t("adminSettings.branding.logo"), asset(logo)],
    [t("adminSettings.branding.icon"), asset(icon)],
    [t("adminSettings.branding.background"), asset(background)],
    [t("adminSettings.branding.dim"), `${dim}%`],
    [
      t("adminSettings.branding.footerTitle"),
      String(links.filter((link) => link.url.trim()).length),
    ],
  ];
  return (
    <BrandingSection
      title={label("summary")}
      description={label("summaryHelp")}
      icon={Info}
    >
      <dl className="divide-y divide-border-subtle text-xs">
        {rows.map(([title, value]) => (
          <div
            key={title}
            className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2"
          >
            <dt className="text-text-secondary">{title}</dt>
            <dd className="min-w-0 max-w-full break-words font-medium">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p
        role="status"
        className={`rounded-lg border p-2.5 text-xs ${dirty ? "border-primary/25 bg-primary/5 text-primary" : "border-border-subtle text-text-secondary"}`}
      >
        {t(
          dirty
            ? "adminSettings.workspace.unsaved"
            : "adminSettings.personalization.editor.savedState",
        )}
      </p>
    </BrandingSection>
  );
}
