import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { PersonalServiceGroup, ServiceSummary } from "@shared/types";
export const SERVICE_DRAG_TYPE = "application/x-tyravex-service";
export const GROUP_DRAG_TYPE = "application/x-tyravex-service-group";
export function OrganizeServiceRow({
  service,
  groups,
  groupId,
  busy,
  first,
  last,
  move,
  shift,
  drop,
}: {
  service: ServiceSummary;
  groups: PersonalServiceGroup[];
  groupId: string | null;
  busy: boolean;
  first: boolean;
  last: boolean;
  move(id: string, group: string | null): void;
  shift(id: string, direction: -1 | 1): void;
  drop(id: string, before: string, group: string | null): void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface p-3"
      onDragOver={(event) => {
        if (!busy && event.dataTransfer.types.includes(SERVICE_DRAG_TYPE))
          event.preventDefault();
      }}
      onDrop={(event) => {
        const id = event.dataTransfer.getData(SERVICE_DRAG_TYPE);
        if (id && !busy) {
          event.preventDefault();
          event.stopPropagation();
          drop(id, service.id, groupId);
        }
      }}
    >
      <button
        type="button"
        draggable={!busy}
        disabled={busy}
        aria-label={t("dashboard.organization.dragService", {
          name: service.name,
        })}
        className="touch-none cursor-grab rounded-lg p-2 text-text-secondary disabled:opacity-40"
        onDragStart={(event) => {
          event.dataTransfer.setData(SERVICE_DRAG_TYPE, service.id);
          event.dataTransfer.effectAllowed = "move";
        }}
      >
        <GripVertical size={17} />
      </button>
      <Link
        to={`/services/${encodeURIComponent(service.id)}`}
        className="min-w-0 flex-1 break-words text-sm font-medium hover:text-primary"
      >
        {service.name}
        <span className="mt-1 block font-mono text-[10px] text-text-secondary">
          {service.id.slice(0, 8)}
        </span>
      </Link>
      <select
        aria-label={t("dashboard.organization.moveService", {
          name: service.name,
        })}
        value={groupId ?? ""}
        disabled={busy}
        onChange={(event) => move(service.id, event.target.value || null)}
        className="max-w-full rounded-lg border border-border-subtle bg-background px-2 py-2 text-xs disabled:opacity-40"
      >
        <option value="">{t("dashboard.organization.ungrouped")}</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={busy || first}
        aria-label={t("dashboard.organization.upService", {
          name: service.name,
        })}
        onClick={() => shift(service.id, -1)}
        className="rounded-lg border border-border-subtle p-2 disabled:opacity-30"
      >
        <ArrowUp size={15} />
      </button>
      <button
        type="button"
        disabled={busy || last}
        aria-label={t("dashboard.organization.downService", {
          name: service.name,
        })}
        onClick={() => shift(service.id, 1)}
        className="rounded-lg border border-border-subtle p-2 disabled:opacity-30"
      >
        <ArrowDown size={15} />
      </button>
    </div>
  );
}
