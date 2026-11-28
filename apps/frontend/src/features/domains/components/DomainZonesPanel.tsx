import { useTranslation } from "react-i18next";
import type { DomainZone } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function DomainZonesPanel({
  zones,
  canEdit,
  onEdit,
}: {
  zones: DomainZone[];
  canEdit: boolean;
  onEdit: (zone: DomainZone | "new") => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("domains.zones")}</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("domains.ui.zonesHelp")}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => onEdit("new")}
            className="rounded-xl bg-primary px-4 py-2 text-sm text-white"
          >
            {t("domains.addZone")}
          </button>
        )}
      </div>
      {zones.length ? (
        <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-background text-xs text-text-secondary">
              <tr>
                <th className="p-4">{t("domains.zone")}</th>
                <th className="p-4">{t("domains.provider")}</th>
                <th className="p-4">{t("domains.ui.status")}</th>
                <th className="p-4">{t("domains.ui.eggRules")}</th>
                <th className="p-4">{t("domains.ui.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((zone) => (
                <tr key={zone.id} className="border-t border-border-subtle">
                  <td className="p-4 font-medium">
                    <PrivateValue value={zone.hostname} />
                    {zone.automatic && (
                      <span className="ml-2 rounded bg-primary/10 px-2 py-1 text-xs text-primary">
                        {t("domains.automatic")}
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-text-secondary">
                    {zone.provider === "CLOUDFLARE"
                      ? "Cloudflare"
                      : t("domains.manual")}
                  </td>
                  <td className="p-4">
                    <span
                      className={
                        zone.enabled
                          ? "text-status-success"
                          : "text-text-secondary"
                      }
                    >
                      {t(
                        zone.enabled
                          ? "domains.enabled"
                          : "domains.disabledShort",
                      )}
                    </span>
                  </td>
                  <td className="p-4 text-text-secondary">
                    {zone.allowedEggKeys?.length
                      ? t("domains.ui.allowedCount", {
                          count: zone.allowedEggKeys.length,
                        })
                      : t("domains.ui.allEggs")}
                  </td>
                  <td className="p-4">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(zone)}
                        className="rounded-lg border border-border-subtle px-3 py-2 text-xs"
                      >
                        {t("domains.editZone")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-border-subtle p-8 text-center text-text-secondary">
          {t("domains.noZones")}
        </p>
      )}
    </section>
  );
}
