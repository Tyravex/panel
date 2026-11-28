import { Copy, Globe, Network } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import type { ServiceNetworkView, ServiceDomainsView } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceConnectionHeader({
  network,
  domains,
}: {
  network?: ServiceNetworkView;
  domains?: ServiceDomainsView;
}) {
  const { t } = useTranslation();
  const primary = domains?.domains.find(
    (domain) => domain.isPrimary && domain.status === "ACTIVE",
  );
  const address =
    primary?.connection ??
    network?.allocations.find((port) => port.primary)?.address ??
    network?.allocations[0]?.address ??
    (domains?.endpoint
      ? `${domains.endpoint.hostname}:${domains.endpoint.port}`
      : null);
  const outbound =
    !!network &&
    network.requirements?.mode !== "required" &&
    !network.allocations.length;
  return (
    <section className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-6 sm:p-8">
      <div className="flex items-center gap-3 text-sm text-text-secondary">
        <Network size={20} className="text-primary" />
        {t("network.ui.connectionTitle")}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="break-all font-mono text-xl font-semibold sm:text-2xl">
            {address ? (
              <PrivateValue value={address} />
            ) : (
              t(
                outbound
                  ? "network.ui.outboundOnly"
                  : "network.ui.missingRequired",
              )
            )}
          </p>
          {primary && (
            <p className="mt-2 flex items-center gap-2 text-xs text-status-success">
              <Globe size={14} />
              {t("domains.ui.primaryActive")}
            </p>
          )}
        </div>
        {address && (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-background px-4 py-3 text-sm"
            onClick={() =>
              void navigator.clipboard.writeText(address).then(
                () => toast.success(t("domains.ui.copied")),
                () => toast.error(t("domains.copyFailed")),
              )
            }
          >
            <Copy size={16} />
            {t("domains.copy")}
          </button>
        )}
      </div>
      <p className="mt-3 max-w-3xl text-sm text-text-secondary">
        {t("network.ui.connectionHelp")}
      </p>
    </section>
  );
}
