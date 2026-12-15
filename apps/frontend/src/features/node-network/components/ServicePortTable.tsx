import { useTranslation } from "react-i18next";
import type { ServiceNetworkView } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";

export function ServicePortTable({ data }: { data: ServiceNetworkView }) {
  const { t } = useTranslation();
  const labels: Record<string, string> = Object.fromEntries(
    (data.requirements?.ports ?? []).map((slot) => [
      slot.name,
      t(`network.ui.purpose.${slot.purpose}`),
    ]),
  );
  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle">
      <table className="w-full text-left text-sm">
        <thead className="bg-background text-xs text-text-secondary">
          <tr>
            <th className="p-3">{t("network.ui.role")}</th>
            <th className="p-3">{t("network.ui.hostPort")}</th>
            <th className="p-3">{t("network.ui.containerPort")}</th>
            <th className="p-3">
              {t("network.ui.publication")}{" "}
              <InfoTip label={t("network.ui.publication")}>
                {t("network.ui.publicationHelp")}
              </InfoTip>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.allocations.map((row) => (
            <tr
              key={`${row.protocol}:${row.port}`}
              className="border-t border-border-subtle"
            >
              <td className="p-3">
                <span className="font-medium">
                  {labels[row.label] ?? row.label}
                </span>
                {row.primary && (
                  <span className="ml-2 rounded bg-primary/10 px-2 py-1 text-xs text-primary">
                    {t("network.ui.primary")}
                  </span>
                )}
              </td>
              <td className="p-3 font-mono">
                <PrivateValue
                  value={row.address ?? `${row.port}/${row.protocol}`}
                />
                <span className="ml-2 text-xs text-text-secondary">
                  {row.protocol.toUpperCase()}
                </span>
              </td>
              <td className="p-3 font-mono">{row.containerPort ?? "—"}</td>
              <td className="p-3">
                <span
                  className={`rounded-lg px-2 py-1 text-xs ${row.publication === "CONFIRMED" ? "bg-status-success/10 text-status-success" : row.publication === "MISMATCH" ? "bg-status-danger/10 text-status-danger" : "bg-primary/10 text-text-secondary"}`}
                >
                  {t(`network.ui.state.${row.publication ?? "UNKNOWN"}`)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data.allocations.length && (
        <p className="p-5 text-sm text-text-secondary">
          {t(
            data.requirements?.mode === "required"
              ? "network.ui.missingRequired"
              : "network.ui.outboundOnly",
          )}
        </p>
      )}
    </div>
  );
}
