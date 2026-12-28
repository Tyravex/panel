import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { nodesApi } from "../api/nodesApi";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { NodeRecord } from "@shared/types";
import { Link } from "react-router-dom";
import { agentUpdatePath } from "./updates/config/navigation";

export function NodeAgent({
  node,
  canReadServices,
  onServices,
}: {
  node: NodeRecord;
  canReadServices: boolean;
  onServices: () => void;
}) {
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const query = useQuery({
    queryKey: ["node-capabilities", node.id, userId, sessionVersion],
    gcTime: 0,
    queryFn: ({ signal }) => nodesApi.capabilities(node.id, signal),
    retry: false,
    refetchInterval: 30000,
  });
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{t("adminNodes.tabs.agent")}</h2>
        <button
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
        >
          {t("adminNodes.refresh")}
        </button>
      </header>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-status-danger">
          {t("adminNodes.agent.loadError")}
        </p>
      )}
      {query.data && (
        <>
          <p
            className={`inline-flex rounded-xl border px-3 py-2 text-sm font-semibold ${query.data.connected ? "border-status-success/30 bg-status-success/10 text-status-success" : "border-status-danger/30 bg-status-danger/10 text-status-danger"}`}
          >
            {t(
              query.data.connected
                ? "adminNodes.agent.connected"
                : "adminNodes.agent.disconnected",
            )}
          </p>
          <p className="text-sm text-text-secondary">
            {t("adminNodes.agent.connectionHelp")}
          </p>
          <p className="text-sm">
            {t("adminNodes.lastSeen")}:{" "}
            {node.lastSeenAt
              ? new Date(node.lastSeenAt).toLocaleString(i18n.language)
              : t("adminNodes.never")}
          </p>
          <details className="rounded-xl border border-border-subtle p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              {t("adminNodes.agent.capabilities")}
            </summary>
            {query.data.capabilities.length ? (
              <ul className="mt-3 space-y-1 text-sm text-text-secondary">
                {query.data.capabilities.map((value) => (
                  <li key={value}>
                    <code>{value}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-text-secondary">
                {t("adminNodes.agent.noCapabilities")}
              </p>
            )}
          </details>
        </>
      )}
      {canReadServices && (
        <button
          type="button"
          onClick={onServices}
          className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary"
        >
          {t("adminNodes.agent.services")}
        </button>
      )}
      <Link
        to={agentUpdatePath(node.id)}
        className="inline-flex rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary"
      >
        {t("adminNodes.updates.inventory.openUpdates")}
      </Link>
    </section>
  );
}
