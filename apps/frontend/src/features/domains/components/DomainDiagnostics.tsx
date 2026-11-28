import { useTranslation } from "react-i18next";
import type { ServiceDomainsView, ServiceNetworkView } from "@shared/types";
import { DomainRecords } from "./DomainRecords";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function DomainDiagnostics({
  data,
  network,
  busy,
  canManage,
  onCheck,
}: {
  data: ServiceDomainsView;
  network?: ServiceNetworkView;
  busy: boolean;
  canManage: boolean;
  onCheck: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
        <h2 className="font-semibold">{t("domains.ui.diagnostics")}</h2>
        <p className="text-sm text-text-secondary">
          {t("domains.ui.diagnosticsHelp")}
        </p>
        <ul className="space-y-2 text-sm">
          <li>
            {t("domains.ui.endpoint")}:{" "}
            <span
              className={
                data.endpoint ? "text-status-success" : "text-status-warning"
              }
            >
              {t(
                data.endpoint
                  ? "domains.ui.configured"
                  : "domains.ui.notConfigured",
              )}
            </span>
          </li>
          <li>
            {t("domains.ui.agentMapping")}:{" "}
            {t(
              network?.inspection === "confirmed"
                ? "network.ui.state.CONFIRMED"
                : "network.ui.state.UNKNOWN",
            )}
          </li>
        </ul>
      </section>
      {data.domains.map((domain) => (
        <section
          key={domain.id}
          className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              <PrivateValue value={domain.hostname} />
            </h3>
            {canManage && (
              <button
                type="button"
                disabled={
                  busy ||
                  !data.enabled ||
                  ["REMOVING", "RELEASED"].includes(domain.status)
                }
                onClick={() => onCheck(domain.id)}
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
              >
                {t("domains.check")}
              </button>
            )}
          </div>
          <p className="text-sm text-text-secondary">
            {t("domains.ui.lastChecked")}:{" "}
            {domain.checkedAt
              ? new Date(domain.checkedAt).toLocaleString(i18n.language)
              : t("domains.ui.notChecked")}
          </p>
          {domain.errorCode && (
            <p className="text-sm text-status-warning">
              {t(`domains.errors.${domain.errorCode}`, {
                defaultValue: t("domains.failed"),
              })}
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-primary">
              {t("domains.records")}
            </summary>
            <div className="mt-4">
              <DomainRecords records={domain.records} />
            </div>
          </details>
        </section>
      ))}
    </div>
  );
}
