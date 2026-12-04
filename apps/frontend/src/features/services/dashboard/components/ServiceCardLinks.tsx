import { ExternalLink, Globe, Map, PanelsTopLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { serviceWebLinks, type ServiceWebLink } from "@shared/types";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceCardLinks({ links }: { links?: ServiceWebLink[] }) {
  const { t } = useTranslation(),
    hidden = usePrivateValue("address");
  const valid = serviceWebLinks(links ?? []) ?? [];
  if (!valid.length) return null;
  return (
    <div
      className="grid gap-3 sm:grid-cols-2"
      aria-label={t("dashboard.cards.serviceLinks")}
    >
      {valid.map((link) => {
        const Icon =
          link.kind === "map"
            ? Map
            : link.kind === "panel"
              ? PanelsTopLeft
              : Globe;
        const content = (
          <>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Icon size={14} />
              {t(`dashboard.cards.linkKinds.${link.kind}`)}
              {!hidden && (
                <ExternalLink size={12} className="ml-auto shrink-0" />
              )}
            </span>
            <span className="mt-1 block truncate text-xs text-text-secondary">
              <PrivateValue value={link.url} />
            </span>
          </>
        );
        return hidden ? (
          <div
            key={link.kind}
            className="min-w-0 rounded-lg border border-border-subtle px-3 py-2.5"
          >
            {content}
          </div>
        ) : (
          <a
            key={link.kind}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto relative z-10 min-w-0 rounded-lg border border-border-subtle px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-primary"
          >
            {content}
          </a>
        );
      })}
    </div>
  );
}
