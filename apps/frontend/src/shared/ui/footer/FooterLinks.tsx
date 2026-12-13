import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { PanelFooterLink } from "@shared/types";
export function FooterLinks({
  links,
  preview = false,
}: {
  links: PanelFooterLink[];
  preview?: boolean;
}) {
  const { t } = useTranslation();
  if (!links.length) return null;
  return (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
      {links.map((link) => {
        const label = t(`adminSettings.branding.footerLabels.${link.kind}`);
        const className = "text-text-secondary hover:text-primary";
        return preview ? (
          <span key={link.kind} className={className}>
            {label}
          </span>
        ) : link.url.startsWith("/") ? (
          <Link key={link.kind} to={link.url} className={className}>
            {label}
          </Link>
        ) : (
          <a
            key={link.kind}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={className}
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}
