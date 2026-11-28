import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { NodeDomainEndpointInput } from "@shared/types";
import { useAuthStore } from "@/app/store/auth.store";
import { api } from "@/shared/api/client";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { networkApi } from "@/features/node-network/network.api";
import { networkError } from "@/features/node-network/networkError";
import { NodeAddressEntries } from "@/features/admin-network/addresses/NodeAddressEntries";
import {
  canManageNodeNetwork,
  canReadNodeNetwork,
} from "@/features/admin-network/config/networkNavigation";

export function NodeDomainNetwork({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const permissions = user?.permissions ?? [];
  const allowed = canReadNodeNetwork(permissions);
  const network = useQuery({
    queryKey: ["node-network", nodeId, user?.id, session],
    queryFn: ({ signal }) => networkApi.get(nodeId, signal),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const endpoint = useQuery({
    queryKey: ["node-domain-endpoint", nodeId, user?.id, session],
    queryFn: async ({ signal }) =>
      (
        await api.get<{ endpoint: NodeDomainEndpointInput | null }>(
          `/admin/domains/nodes/${nodeId}/endpoint`,
          { signal },
        )
      ).data.endpoint,
    retry: false,
  });
  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
        <h2 className="text-lg font-semibold">
          {t("network.admin.nodeSummaryTitle")}
        </h2>
        <p className="mt-2 text-sm text-text-secondary">
          {t("network.admin.nodeSummaryHelp")}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {canManageNodeNetwork(permissions) && (
            <Link
              to={`/admin/network/addresses?nodeId=${encodeURIComponent(nodeId)}`}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
            >
              {t("network.admin.editAddresses")}
            </Link>
          )}
          {allowed && (
            <Link
              to={`/admin/network/ports?nodeId=${encodeURIComponent(nodeId)}&manage=1`}
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            >
              {t("network.admin.nodeAllocations")}
            </Link>
          )}
          {permissions.includes("domain:read") &&
            permissions.includes("service:read:any") && (
              <Link
                to={`/admin/network/domains?section=assignments&nodeId=${encodeURIComponent(nodeId)}`}
                className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
              >
                {t("domains.ui.tab.assignments")}
              </Link>
            )}
        </div>
      </div>
      {(network.isError || endpoint.isError) && (
        <p role="alert" className="text-status-danger">
          {networkError(network.error ?? endpoint.error, t)}
        </p>
      )}
      {network.data?.addresses !== undefined ? (
        <div className="rounded-2xl border border-border-subtle bg-surface">
          <NodeAddressEntries
            addresses={network.data.addresses}
            filter="all"
            canEdit={false}
            onEdit={() => {}}
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-border-subtle bg-surface p-5">
            <h3 className="font-semibold">{t("network.admin.connection")}</h3>
            <p className="mt-3 font-mono text-sm">
              {allowed ? (
                network.isPending ? (
                  t("network.loading")
                ) : (
                  <PrivateValue
                    value={
                      network.data?.connectionHost ?? t("network.admin.notSet")
                    }
                  />
                )
              ) : (
                t("network.admin.nodeAccessRequired")
              )}
            </p>
          </article>
          <article className="rounded-2xl border border-border-subtle bg-surface p-5">
            <h3 className="font-semibold">{t("network.admin.publicDns")}</h3>
            <p className="mt-3 font-mono text-sm">
              {endpoint.isPending ? (
                t("network.loading")
              ) : (
                <PrivateValue
                  value={
                    endpoint.data?.hostname ?? t("network.admin.optionalNotSet")
                  }
                />
              )}
            </p>
            {endpoint.data?.ipv4 && (
              <p className="mt-2 text-sm">
                <PrivateValue value={endpoint.data.ipv4} />
              </p>
            )}
            {endpoint.data?.ipv6 && (
              <p className="mt-2 text-sm">
                <PrivateValue value={endpoint.data.ipv6} />
              </p>
            )}
          </article>
        </div>
      )}
      {network.data && (
        <article className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
          <h3 className="font-semibold">{t("network.admin.ports")}</h3>
          <p className="text-sm text-text-secondary">
            {t("network.admin.nodePorts", {
              pools: network.data.pools.length,
              count: network.data.allocations.length,
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            {network.data.pools.map((pool) => (
              <span
                key={pool.id}
                className="rounded-lg border border-border-subtle px-3 py-2 font-mono text-sm"
              >
                <PrivateValue value={`${pool.startPort}–${pool.endPort}`} /> /{" "}
                {pool.protocol.toUpperCase()} ·{" "}
                {t(pool.isEnabled ? "common.enabled" : "network.disabled")}
              </span>
            ))}
          </div>
          {!network.data.pools.length && (
            <p className="text-sm text-text-secondary">
              {t("network.admin.emptyPools")}
            </p>
          )}
          <p className="text-xs text-text-secondary">
            {t("network.admin.groupHelp")}
          </p>
        </article>
      )}
    </section>
  );
}
