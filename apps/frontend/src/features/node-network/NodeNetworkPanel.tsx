import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { networkApi } from "./network.api";
import { networkError } from "./networkError";
import { NodeConnectionForm } from "./components/NodeConnectionForm";
import { PortPoolForm } from "./components/PortPoolForm";
import { PortPools } from "./components/PortPools";
export function NodeNetworkPanel({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const permissions = useAuthStore((state) => state.user)?.permissions ?? [];
  const canEdit = permissions.includes("node:manage");
  const canReserve =
    canEdit &&
    permissions.includes("service:read:any") &&
    permissions.includes("service:manage:any");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["node-network", nodeId],
    queryFn: ({ signal }) => networkApi.get(nodeId, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await query.refetch();
      return true;
    } catch (failure) {
      setError(networkError(failure, t));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      {(error || query.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/25 p-4 text-sm text-rose-300"
        >
          {error || networkError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("network.loading")}</p>}
      {query.data && (
        <>
          <NodeConnectionForm
            key={query.dataUpdatedAt}
            host={query.data.connectionHost}
            busy={busy}
            canEdit={canEdit}
            onSave={(host) => void action(() => networkApi.host(nodeId, host))}
          />
          <PortPools
            data={query.data}
            busy={busy}
            canEdit={canEdit}
            canReserve={canReserve}
            onToggle={(id, enabled) =>
              void action(() => networkApi.toggle(nodeId, id, enabled))
            }
            onRemove={(id) =>
              void action(() => networkApi.removePool(nodeId, id))
            }
            onReserve={(input) =>
              void action(() => networkApi.reserve(nodeId, input))
            }
            onRelease={(id) =>
              void action(() => networkApi.release(nodeId, id))
            }
          />
          {canEdit && (
            <PortPoolForm
              busy={busy}
              onSave={(input) => action(() => networkApi.pool(nodeId, input))}
            />
          )}
        </>
      )}
    </div>
  );
}
