import { Link } from "react-router-dom";
import { useServicePermission } from "@/features/services/access/ServiceAccessContext";
import {
  Download,
  Eye,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { DragEvent, MouseEvent } from "react";
import {
  serviceDate,
  serviceNumber,
} from "@/features/services/lib/serviceFormatting";
import type { RuntimeFile } from "@/features/services/workspace/api/workspaceApi";
import { getEntryIcon } from "../utils/files/icons";
export type RuntimeAction =
  | "rename"
  | "remove"
  | "details"
  | "preview"
  | "move"
  | "copy"
  | "archive"
  | "extract"
  | "download";
interface Props {
  serviceId: string;
  entries: RuntimeFile[];
  selected: string[];
  favorites: string[];
  busy: boolean;
  dropTarget: string | null;
  onSelect: (path: string, ctrl: boolean, shift: boolean) => void;
  onAll: () => void;
  onNavigate: (path: string) => void;
  onAction: (action: RuntimeAction, entries: RuntimeFile[]) => void;
  onFavorite: (path: string) => void;
  onMenu: (entry: RuntimeFile, event: MouseEvent) => void;
  onDragStart: (entry: RuntimeFile, event: DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (path: string, event: DragEvent) => void;
  onDrop: (path: string, event: DragEvent) => void;
}
export function RuntimeFilesTable(props: Props) {
  const canWrite = useServicePermission("service:files:write");
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const tr = (key: string) => t(`services.live.${key}`);
  const button =
    "inline-flex items-center gap-2 rounded-lg border border-border-subtle p-2 text-sm hover:bg-primary/10 disabled:opacity-40";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-elevated/50 text-text-secondary">
          <tr>
            <th className="w-10 p-3">
              <input
                type="checkbox"
                disabled={props.busy}
                checked={
                  props.entries.length > 0 &&
                  props.entries.every((entry) =>
                    props.selected.includes(entry.path),
                  )
                }
                onChange={props.onAll}
                aria-label={t("services.filesV2.selectAll")}
              />
            </th>
            <th className="p-3">{tr("name")}</th>
            <th className="p-3">{tr("size")}</th>
            <th className="p-3">{tr("modified")}</th>
            <th className="p-3">{tr("actions")}</th>
          </tr>
        </thead>
        <tbody>
          {props.entries.map((entry) => {
            const Icon = getEntryIcon(entry, {});
            const selected = props.selected.includes(entry.path);
            return (
              <tr
                key={entry.path}
                tabIndex={0}
                aria-selected={selected}
                draggable={canWrite && !entry.symlink && !props.busy}
                onDragStart={(event) => props.onDragStart(entry, event)}
                onDragEnd={props.onDragEnd}
                onDragOver={
                  entry.kind === "folder" && !entry.symlink
                    ? (event) => props.onDragOver(entry.path, event)
                    : undefined
                }
                onDrop={
                  entry.kind === "folder" && !entry.symlink
                    ? (event) => props.onDrop(entry.path, event)
                    : undefined
                }
                onContextMenu={(event) => {
                  if (!props.busy) props.onMenu(entry, event);
                }}
                onClick={(event) => {
                  if (!(event.target as Element).closest("button,a,input")) {
                    event.currentTarget.focus();
                    props.onSelect(
                      entry.path,
                      event.ctrlKey || event.metaKey,
                      event.shiftKey,
                    );
                  }
                }}
                className={`border-t border-border-subtle outline-offset-[-2px] focus-visible:outline focus-visible:outline-primary ${props.dropTarget === entry.path ? "bg-primary/20" : selected ? "bg-primary/10" : "hover:bg-surface-elevated/50"}`}
              >
                <td className="p-3">
                  <input
                    type="checkbox"
                    aria-label={t("services.filesV2.selectNamed", {
                      name: entry.name,
                    })}
                    disabled={props.busy}
                    checked={selected}
                    readOnly
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onSelect(entry.path, true, event.shiftKey);
                    }}
                  />
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <Icon size={19} className="shrink-0 text-primary" />
                    {entry.symlink ? (
                      <span>{entry.name} ↗</span>
                    ) : entry.kind === "folder" ? (
                      <button
                        disabled={props.busy}
                        className="break-all text-left text-primary"
                        onClick={() => props.onNavigate(entry.path)}
                      >
                        {entry.name}
                      </button>
                    ) : (
                      <Link
                        className="break-all text-primary"
                        onClick={(event) => {
                          if (props.busy) event.preventDefault();
                        }}
                        to={`/services/${props.serviceId}/files/edit?path=${encodeURIComponent(entry.path)}`}
                      >
                        {entry.name}
                      </Link>
                    )}
                    <button
                      type="button"
                      className="ml-auto shrink-0 p-1 text-text-secondary hover:text-status-warning"
                      aria-pressed={props.favorites.includes(entry.path)}
                      aria-label={t("services.filesV2.favorite", {
                        name: entry.name,
                      })}
                      onClick={() => props.onFavorite(entry.path)}
                    >
                      <Star
                        size={15}
                        className={
                          props.favorites.includes(entry.path)
                            ? "fill-status-warning text-status-warning"
                            : ""
                        }
                      />
                    </button>
                  </div>
                  <p
                    className="mt-1 truncate text-xs text-text-secondary"
                    title={entry.path}
                  >
                    {entry.path}
                  </p>
                </td>
                <td className="whitespace-nowrap p-3 tabular-nums">
                  {entry.kind === "folder"
                    ? "—"
                    : `${serviceNumber(entry.bytes / 1024, language, 1)} KiB`}
                </td>
                <td className="whitespace-nowrap p-3 text-text-secondary">
                  {serviceDate(entry.modified, language)}
                </td>
                <td className="p-3">
                  <div className="flex gap-2">
                    {entry.kind === "file" && !entry.symlink && (
                      <>
                        <button
                          className={button}
                          disabled={props.busy}
                          aria-label={`${tr("download")} ${entry.name}`}
                          onClick={() => props.onAction("download", [entry])}
                        >
                          <Download size={15} />
                        </button>
                        <button
                          className={button}
                          disabled={props.busy}
                          aria-label={t("services.filesV2.previewNamed", {
                            name: entry.name,
                          })}
                          onClick={() => props.onAction("preview", [entry])}
                        >
                          <Eye size={15} />
                        </button>
                      </>
                    )}
                    <button
                      className={button}
                      disabled={props.busy || !canWrite || entry.symlink}
                      title={
                        !canWrite ? t("services.access.menuDenied") : undefined
                      }
                      aria-label={`${tr("rename")} ${entry.name}`}
                      onClick={() => props.onAction("rename", [entry])}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className={button}
                      disabled={props.busy || !canWrite}
                      title={
                        !canWrite ? t("services.access.menuDenied") : undefined
                      }
                      aria-label={`${tr("remove")} ${entry.name}`}
                      onClick={() => props.onAction("remove", [entry])}
                    >
                      <Trash2 size={15} />
                    </button>
                    <button
                      className={button}
                      disabled={props.busy}
                      aria-label={t("services.filesV2.more", {
                        name: entry.name,
                      })}
                      onClick={(event) => props.onMenu(entry, event)}
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
