import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { OverviewData } from "./overview.api";
export function OverviewNodes({
  nodes,
}: {
  nodes: NonNullable<OverviewData["nodes"]>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <h2 className="p-5 text-lg font-semibold">
        {t("appearance.overview.nodes")}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-y border-border-subtle text-text-secondary">
            <tr>
              {["node", "connection", "lastSeen", "services"].map((key) => (
                <th key={key} className="px-5 py-3">
                  {t(`appearance.overview.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nodes.map((node) => (
              <tr
                key={node.id}
                className="border-b border-border-subtle last:border-0"
              >
                <td className="px-5 py-4">
                  <Link
                    to={`/admin/nodes/${encodeURIComponent(node.id)}`}
                    className="text-primary"
                  >
                    {node.name}
                  </Link>
                </td>
                <td className="px-5 py-4">
                  <span
                    className={
                      node.status === "ONLINE"
                        ? "text-status-success"
                        : "text-status-warning"
                    }
                  >
                    {t(`appearance.overview.nodeStatus.${node.status}`)}
                  </span>
                </td>
                <td className="px-5 py-4 text-text-secondary">
                  {node.lastSeenAt
                    ? new Intl.DateTimeFormat(i18n.language, {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(new Date(node.lastSeenAt))
                    : t("appearance.none")}
                </td>
                <td className="px-5 py-4">{node._count.services}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="p-5 text-xs text-text-secondary">
        {t("appearance.overview.telemetryHint")}
      </p>
    </section>
  );
}
