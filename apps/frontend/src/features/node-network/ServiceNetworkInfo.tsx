import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/InfoTip";
import { networkApi } from "./network.api";
import { networkError } from "./networkError";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
export function ServiceNetworkInfo({
  serviceId,
  admin = false,
}: {
  serviceId: string;
  admin?: boolean;
}) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ["service-network", serviceId, admin],
    queryFn: ({ signal }) => networkApi.service(serviceId, admin, signal),
    retry: false,
  });
  return (
    <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {t("network.serviceAddresses")}
        <InfoTip label={t("network.portsInfo")}>
          {t("network.portsHelp")}
        </InfoTip>
      </h2>
      {query.isError && (
        <p role="alert" className="text-sm text-rose-300">
          {networkError(query.error, t)}
        </p>
      )}
      {query.data && (
        <>
          {query.data.connectionHost ? (
            <p className="text-sm text-text-secondary">
              {t(`network.scope.${query.data.addressScope}`)}
            </p>
          ) : (
            <p className="text-sm text-text-secondary">{t("network.noHost")}</p>
          )}
          {!query.data.allocations.length && (
            <p className="text-sm text-text-secondary">
              {t("network.noPorts")}
            </p>
          )}
          {query.data.allocations.map((row) => (
            <div
              key={`${row.protocol}:${row.port}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle p-3"
            >
              <code className="select-all break-all text-sm">
                <PrivateValue
                  value={row.address ?? `${row.port}/${row.protocol}`}
                />
              </code>
              <span className="text-xs text-text-secondary">
                {row.protocol.toUpperCase()} · {row.label} ·{" "}
                {t(
                  row.published
                    ? "network.publishedMapping"
                    : "network.reserved",
                )}
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
