import type { NodeRecord, NodeStatus } from "@shared/types";
import { KeyRound, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { formatDate } from "../lib/nodePresentation";
export function NodeTable({
  items,
  canManage,
  canDelete,
  busyId,
  rotateToken,
  openDeleteDialog,
}: {
  items: NodeRecord[];
  canManage: boolean;
  canDelete: boolean;
  busyId: string | null;
  rotateToken: (node: NodeRecord) => Promise<void>;
  openDeleteDialog: (node: NodeRecord, trigger: HTMLButtonElement) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const statusLabel = (status: NodeStatus): string => {
    switch (status) {
      case "ONLINE":
        return t("adminNodes.online");
      case "OFFLINE":
        return t("adminNodes.offline");
      case "MAINTENANCE":
        return t("adminNodes.maintenance");
      default:
        return status;
    }
  };

  const statusClass = (status: NodeStatus): string => {
    switch (status) {
      case "ONLINE":
        return "border-emerald-500/25 bg-emerald-500/10 text-emerald-400";
      case "MAINTENANCE":
        return "border-amber-500/25 bg-amber-500/10 text-amber-400";
      default:
        return "border-slate-500/25 bg-slate-500/10 text-slate-300";
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border-subtle text-text-secondary">
            <th className="px-3 py-3 font-medium">{t("adminNodes.name")}</th>
            <th className="px-3 py-3 font-medium">{t("adminNodes.status")}</th>
            <th className="px-3 py-3 font-medium">
              {t("adminNodes.lastSeen")}
            </th>
            <th className="px-3 py-3 font-medium">{t("adminNodes.created")}</th>
            <th className="px-3 py-3 text-right font-medium">
              {t("adminNodes.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((node) => (
            <tr
              key={node.id}
              className="border-b border-border-subtle/70 last:border-0"
            >
              <td className="px-3 py-4 font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/admin/nodes/${encodeURIComponent(node.id)}`)
                  }
                  className="text-left hover:text-primary hover:underline"
                >
                  {node.name}
                </button>
              </td>
              <td className="px-3 py-4">
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${statusClass(node.status)}`}
                >
                  {statusLabel(node.status)}
                </span>
              </td>
              <td className="px-3 py-4 text-text-secondary">
                {formatDate(node.lastSeenAt, locale, t("adminNodes.never"))}
              </td>
              <td className="px-3 py-4 text-text-secondary">
                {formatDate(node.createdAt, locale, t("adminNodes.never"))}
              </td>
              <td className="px-3 py-4 text-right">
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/admin/nodes/${encodeURIComponent(node.id)}?tab=settings`,
                      )
                    }
                    disabled={!canManage}
                    className="inline-flex items-center gap-2 rounded-lg border border-primary/40 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                  >
                    <Pencil size={15} aria-hidden="true" />
                    {t("common.edit")}
                  </button>

                  <button
                    type="button"
                    onClick={() => void rotateToken(node)}
                    disabled={!canManage || busyId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium hover:bg-white/5 disabled:opacity-50"
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    {busyId === node.id
                      ? t("adminNodes.saving")
                      : t("adminNodes.rotate")}
                  </button>

                  <button
                    type="button"
                    onClick={(event) =>
                      openDeleteDialog(node, event.currentTarget)
                    }
                    disabled={!canDelete || busyId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    {t("adminNodes.delete")}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
