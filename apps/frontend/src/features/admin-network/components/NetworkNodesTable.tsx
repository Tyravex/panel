import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AdminNetworkNode } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function NetworkNodesTable({
  rows,
  diagnostics,
  canEdit,
  onEdit,
  onPorts,
}: {
  rows: AdminNetworkNode[];
  diagnostics: boolean;
  canEdit: boolean;
  onEdit: (node: AdminNetworkNode) => void;
  onPorts: (nodeId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="bg-background text-xs text-text-secondary">
          <tr>
            {["node", "connection", "publicDns", "ports", "actions"].map(
              (key) => (
                <th key={key} className="p-4">
                  {t(`network.admin.${key}`)}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((node) => (
            <tr
              key={node.id}
              className="border-t border-border-subtle align-top"
            >
              <td className="p-4">
                <Link
                  to={`/admin/nodes/${node.id}?tab=network`}
                  className="font-medium text-primary"
                >
                  {node.name}
                </Link>
              </td>
              <td className="p-4">
                <PrivateValue
                  value={node.connectionHost ?? t("network.admin.notSet")}
                />
                {diagnostics && !node.connectionHost && (
                  <p className="mt-2 max-w-xs text-xs text-status-warning">
                    {t("network.admin.gameAddressMissing")}
                  </p>
                )}
              </td>
              <td className="space-y-1 p-4">
                {node.endpoint ? (
                  <>
                    <p>
                      <PrivateValue value={node.endpoint.hostname} />
                    </p>
                    {node.endpoint.ipv4 && (
                      <p className="font-mono text-xs text-text-secondary">
                        <PrivateValue value={node.endpoint.ipv4} />
                      </p>
                    )}
                    {node.endpoint.ipv6 && (
                      <p className="font-mono text-xs text-text-secondary">
                        <PrivateValue value={node.endpoint.ipv6} />
                      </p>
                    )}
                  </>
                ) : (
                  <span className="text-text-secondary">
                    {t("network.admin.optionalNotSet")}
                  </span>
                )}
              </td>
              <td className="p-4">
                <p>
                  {t("network.admin.nodePorts", {
                    pools: node.pools,
                    count: node.primaryPorts + node.reservations,
                  })}
                </p>
                {diagnostics && !node.pools && (
                  <p className="mt-2 max-w-xs text-xs text-status-warning">
                    {t("network.admin.poolsMissing")}
                  </p>
                )}
              </td>
              <td className="space-y-2 p-4">
                <div className="flex flex-wrap gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(node)}
                      className="rounded-lg border border-border-subtle px-3 py-2 text-primary"
                    >
                      {t("network.admin.editAddresses")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onPorts(node.id)}
                    className="rounded-lg border border-border-subtle px-3 py-2"
                  >
                    {t("network.admin.viewPorts")}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-6 text-text-secondary">{t("network.admin.empty")}</p>
      )}
    </div>
  );
}
