import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { nodesApi } from "../../api/nodesApi";
import { AgentUpdates } from "./AgentUpdates";
import { agentUpdatesPath } from "./config/navigation";
export function AgentUpdateDetails({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user),
    session = useAuthStore((s) => s.sessionVersion);
  const canRead = !!user?.permissions.includes("node:read");
  const node = useQuery({
    queryKey: ["agent-update-node", nodeId, user?.id, session, canRead],
    queryFn: ({ signal }) => nodesApi.getById(nodeId, signal),
    enabled: canRead,
    gcTime: 0,
    retry: false,
  });
  return (
    <div className="space-y-4">
      <Link className="text-sm text-primary" to={agentUpdatesPath}>
        ← {t("adminNodes.updates.inventory.back")}
      </Link>
      {node.isPending && <p role="status">{t("common.loading")}</p>}
      {node.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {t("adminNodes.updates.errors.REQUEST_FAILED")}
        </p>
      )}
      {node.data && (
        <section className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-5">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">{node.data.name}</h1>
              <p className="mt-1 break-all font-mono text-xs text-text-secondary">
                {nodeId}
              </p>
            </div>
            <Link
              className="rounded-lg border border-border-subtle px-3 py-2 text-xs text-primary"
              to={`/admin/nodes/${encodeURIComponent(nodeId)}?tab=agent`}
            >
              {t("adminNodes.updates.inventory.nodeDetails")}
            </Link>
          </header>
          <AgentUpdates key={nodeId} nodeId={nodeId} />
        </section>
      )}
    </div>
  );
}
