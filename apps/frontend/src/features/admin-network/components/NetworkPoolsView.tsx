import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { NodeNetworkPanel } from "@/features/node-network/NodeNetworkPanel";
import { networkError } from "@/features/node-network/networkError";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { Modal } from "@/shared/ui/dialog/Modal";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import {
  useNetworkFilters,
  useNetworkIdentity,
  useNetworkPools,
} from "../hooks/useNetworkLists";
import { canManageNodeNetwork } from "../config/networkNavigation";
import { NetworkListFilters } from "./NetworkListFilters";
import { NetworkNodePicker } from "./NetworkNodePicker";

export function NetworkPoolsView() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { user, allowed } = useNetworkIdentity();
  const { values, change } = useNetworkFilters(["protocol"]);
  const query = useNetworkPools(values);
  const [params] = useSearchParams();
  const [open, setOpen] = useState(params.get("manage") === "1"),
    [nodeId, setNodeId] = useState(values.nodeId ?? ""),
    [busy, setBusy] = useState(false);
  if (!allowed) return <p>{t("network.admin.nodeAccessRequired")}</p>;
  function manage(id: string) {
    setNodeId(id);
    setOpen(true);
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-text-secondary">
          {t("network.admin.help.ports")}
        </p>
        {canManageNodeNetwork(user?.permissions ?? []) && (
          <button
            type="button"
            onClick={() => manage(values.nodeId ?? "")}
            className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white"
          >
            {t("network.addPool")}
          </button>
        )}
      </div>
      <NetworkListFilters values={values} change={change} ports />
      {values.nodeId && (
        <button
          type="button"
          onClick={() => manage(values.nodeId)}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
        >
          {t("network.admin.nodeAllocations")}
        </button>
      )}
      {query.isPending && <p role="status">{t("network.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-status-danger">
          {networkError(query.error, t)}
        </p>
      )}
      {query.data && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-background text-xs text-text-secondary">
                <tr>
                  {["node", "range", "usage", "status", "actions"].map(
                    (key) => (
                      <th key={key} className="p-4">
                        {t(`network.admin.${key}`)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((pool) => (
                  <tr key={pool.id} className="border-t border-border-subtle">
                    <td className="p-4 font-medium">
                      {pool.node.name}
                      {pool.addressName && (
                        <p className="mt-1 text-xs text-primary">
                          {pool.addressName}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-text-secondary">
                        {pool.label}
                      </p>
                    </td>
                    <td className="p-4 font-mono">
                      <PrivateValue
                        value={`${pool.startPort}–${pool.endPort}`}
                      />{" "}
                      / {pool.protocol.toUpperCase()}
                    </td>
                    <td className="p-4">
                      {t("network.admin.poolUsage", {
                        used: pool.usedPorts,
                        free: pool.isEnabled
                          ? Math.max(
                              0,
                              pool.endPort -
                                pool.startPort +
                                1 -
                                (pool.unavailablePorts ?? pool.usedPorts),
                            )
                          : 0,
                      })}
                      <p className="mt-1 text-xs text-text-secondary">
                        {t("network.excludedCount", {
                          count: pool.excludedPorts ?? 0,
                        })}
                      </p>
                    </td>
                    <td className="p-4">
                      <span
                        className={
                          pool.isEnabled
                            ? "text-status-success"
                            : "text-status-danger"
                        }
                      >
                        {t(
                          pool.isEnabled
                            ? "common.enabled"
                            : "network.disabled",
                        )}
                      </span>
                    </td>
                    <td className="p-4">
                      <button
                        type="button"
                        onClick={() => manage(pool.node.id)}
                        className="rounded-lg border border-border-subtle px-3 py-2 text-primary"
                      >
                        {t("network.admin.nodeAllocations")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.data.items.length && (
              <p className="p-6 text-text-secondary">
                {t("network.admin.emptyPools")}
              </p>
            )}
          </div>
          <ListPagination
            {...query.data}
            busy={query.isFetching}
            onPage={(page) => change("page", String(page))}
          />
        </>
      )}
      {open && (
        <Modal
          open
          title={t("network.admin.nodeAllocations")}
          description={t("network.admin.groupHelp")}
          busy={busy}
          onClose={() => setOpen(false)}
        >
          <div className="space-y-5">
            <NetworkNodePicker
              value={nodeId}
              required
              disabled={busy}
              onChange={setNodeId}
            />
            {nodeId && (
              <NodeNetworkPanel
                key={nodeId}
                nodeId={nodeId}
                portsOnly
                onBusyChange={setBusy}
                onSaved={() =>
                  client.invalidateQueries({ queryKey: ["admin-network"] })
                }
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
