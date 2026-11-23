import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { NodeDomainEndpointInput } from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import { domainsApi } from "./api/domainsApi";
import { domainError } from "./lib/domainError";
import { NodeDomainEndpointForm } from "./components/NodeDomainEndpointForm";
import { NodeNetworkPanel } from "@/features/node-network/NodeNetworkPanel";
import { InfoTip } from "@/shared/ui/InfoTip";
export function NodeDomainNetwork({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const canEdit = !!useAuthStore((state) => state.user)?.permissions.includes(
    "node:manage",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["node-domain-endpoint", nodeId],
    queryFn: async ({ signal }) =>
      (
        await api.get<{
          id: string;
          name: string;
          endpoint: NodeDomainEndpointInput | null;
        }>(`/admin/domains/nodes/${nodeId}/endpoint`, { signal })
      ).data,
    retry: false,
  });
  async function save(value: NodeDomainEndpointInput) {
    setBusy(true);
    setError(null);
    try {
      await domainsApi.endpoint(nodeId, value);
      await query.refetch();
    } catch (failure) {
      setError(domainError(failure, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4">
      <NodeNetworkPanel nodeId={nodeId} />
      <details className="rounded-2xl border border-border-subtle bg-surface p-4">
        <summary className="cursor-pointer font-semibold">
          {t("network.publicDnsOptional")}{" "}
          <InfoTip label={t("network.publicDnsInfo")}>
            {t("network.publicDnsHelp")}
          </InfoTip>
        </summary>
        {(error || query.isError) && (
          <p role="alert" className="text-rose-300">
            {error || domainError(query.error, t)}
          </p>
        )}
        {query.isPending && <p role="status">{t("domains.loading")}</p>}
        {query.data && (
          <NodeDomainEndpointForm
            key={query.dataUpdatedAt}
            node={query.data}
            busy={busy}
            canEdit={canEdit}
            onSave={(value) => void save(value)}
          />
        )}
      </details>
    </section>
  );
}
