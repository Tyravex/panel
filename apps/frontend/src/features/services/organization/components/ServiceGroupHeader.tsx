import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GripVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PersonalServiceGroup } from "@shared/types";
import { GROUP_DRAG_TYPE, SERVICE_DRAG_TYPE } from "./OrganizeServiceRow";
import { groupColors } from "../model/groupColors";
export function ServiceGroupHeader({
  group,
  count,
  organizing,
  busy,
  first,
  last,
  toggle,
  edit,
  remove,
  shift,
  moveService,
  moveGroup,
}: {
  group: PersonalServiceGroup | null;
  count: number;
  organizing: boolean;
  busy: boolean;
  first: boolean;
  last: boolean;
  toggle(): void;
  edit(): void;
  remove(): void;
  shift(direction: -1 | 1): void;
  moveService(id: string): void;
  moveGroup(id: string): void;
}) {
  const { t } = useTranslation();
  return (
    <header
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2 ${organizing ? "border-dashed" : ""}`}
      style={{
        borderInlineStart: `3px solid ${group ? groupColors[group.color] : "var(--color-border-subtle)"}`,
      }}
      onDragOver={(event) => {
        if (
          organizing &&
          !busy &&
          [SERVICE_DRAG_TYPE, GROUP_DRAG_TYPE].some((type) =>
            event.dataTransfer.types.includes(type),
          )
        )
          event.preventDefault();
      }}
      onDrop={(event) => {
        if (!organizing || busy) return;
        const service = event.dataTransfer.getData(SERVICE_DRAG_TYPE),
          draggedGroup = event.dataTransfer.getData(GROUP_DRAG_TYPE);
        if (service || draggedGroup) {
          event.preventDefault();
          if (service) moveService(service);
          else if (group) moveGroup(draggedGroup);
        }
      }}
    >
      {organizing && group && (
        <button
          type="button"
          draggable={!busy}
          disabled={busy}
          aria-label={t("dashboard.organization.dragGroup", {
            name: group.name,
          })}
          className="cursor-grab rounded-lg p-1 text-text-secondary"
          onDragStart={(event) => {
            event.dataTransfer.setData(GROUP_DRAG_TYPE, group.id);
            event.dataTransfer.effectAllowed = "move";
          }}
        >
          <GripVertical size={17} />
        </button>
      )}
      {group ? (
        <button
          type="button"
          disabled={busy || organizing}
          aria-expanded={organizing || !group.collapsed}
          onClick={toggle}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold"
        >
          {!organizing && (
            <ChevronDown
              size={16}
              className={group.collapsed ? "-rotate-90" : ""}
            />
          )}
          <span className="break-words">{group.name}</span>
          <span className="rounded-full bg-background px-2 py-0.5 text-xs text-text-secondary">
            {count}
          </span>
        </button>
      ) : (
        <h3 className="min-w-0 flex-1 text-sm font-semibold">
          {t("dashboard.organization.ungrouped")}{" "}
          <span className="text-text-secondary">({count})</span>
        </h3>
      )}
      {organizing && group && (
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            disabled={busy || first}
            aria-label={t("dashboard.organization.upGroup", {
              name: group.name,
            })}
            onClick={() => shift(-1)}
            className="rounded-lg p-2 disabled:opacity-30"
          >
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            disabled={busy || last}
            aria-label={t("dashboard.organization.downGroup", {
              name: group.name,
            })}
            onClick={() => shift(1)}
            className="rounded-lg p-2 disabled:opacity-30"
          >
            <ArrowDown size={15} />
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label={t("dashboard.organization.editGroup")}
            onClick={edit}
            className="rounded-lg p-2"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label={t("dashboard.organization.deleteGroup")}
            onClick={remove}
            className="rounded-lg p-2 text-rose-300"
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </header>
  );
}
