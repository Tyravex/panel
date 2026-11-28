import { MoreHorizontal, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceDomainView } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceDomainsTable({
  domains,
  onSelect,
}: {
  domains: ServiceDomainView[];
  onSelect: (domain: ServiceDomainView) => void;
}) {
  const { t } = useTranslation();
  if (!domains.length)
    return (
      <div className="rounded-2xl border border-dashed border-border-subtle p-10 text-center">
        <p className="font-medium">{t("domains.empty")}</p>
        <p className="mt-2 text-sm text-text-secondary">
          {t("domains.ui.emptyHelp")}
        </p>
      </div>
    );
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="bg-background text-xs text-text-secondary">
          <tr>
            <th className="p-4">{t("domains.hostname")}</th>
            <th className="p-4">{t("domains.addressType")}</th>
            <th className="p-4">{t("domains.ui.status")}</th>
            <th className="p-4">{t("domains.ui.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {domains.map((domain) => (
            <tr key={domain.id} className="border-t border-border-subtle">
              <td className="p-4">
                <span className="inline-flex items-center gap-2 font-medium">
                  <PrivateValue value={domain.hostname} />
                  {domain.isPrimary && (
                    <Star
                      size={15}
                      className="fill-primary text-primary"
                      aria-label={t("domains.primary")}
                    />
                  )}
                </span>
                {domain.alias && (
                  <p className="mt-1 text-xs text-text-secondary">
                    {domain.alias}
                  </p>
                )}
              </td>
              <td className="p-4 text-text-secondary">
                {t(
                  domain.kind === "MANAGED"
                    ? "domains.managed"
                    : "domains.custom",
                )}
              </td>
              <td className="p-4">
                <span
                  className={`rounded-lg px-2 py-1 text-xs ${domain.status === "ACTIVE" ? "bg-status-success/10 text-status-success" : domain.status === "ERROR" ? "bg-status-danger/10 text-status-danger" : "bg-status-warning/10 text-status-warning"}`}
                >
                  {t(`domains.status.${domain.status}`)}
                </span>
              </td>
              <td className="p-4">
                <button
                  type="button"
                  onClick={() => onSelect(domain)}
                  className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs hover:bg-primary/10"
                >
                  <MoreHorizontal size={16} />
                  {t("domains.ui.details")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
