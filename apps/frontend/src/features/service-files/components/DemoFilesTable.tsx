import { Folder, MoreHorizontal } from "lucide-react";
import { MENU_WIDTH } from "../demo/explorer.constants";
import type { useDemoFileExplorer } from "../hooks/useDemoFileExplorer";
import { getEntryIcon } from "../utils/files/icons";
import { getParent } from "../utils/files/paths";

type Props = Pick<
  ReturnType<typeof useDemoFileExplorer>,
  | "t"
  | "entries"
  | "openContextMenu"
  | "navigate"
  | "openEditor"
  | "selectedPaths"
  | "selectEntry"
  | "binaryFiles"
  | "explorer"
  | "favorites"
  | "toggleFavorite"
  | "contextMenu"
  | "setContextMenu"
> & { isDemoMode: boolean };
export function DemoFilesTable({
  t,
  entries,
  openContextMenu,
  navigate,
  openEditor,
  selectedPaths,
  selectEntry,
  binaryFiles,
  explorer,
  favorites,
  toggleFavorite,
  contextMenu,
  setContextMenu,
  isDemoMode,
}: Props) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[510px] text-left text-sm">
        <thead className="border-b border-border-subtle bg-white/[0.03] text-xs text-text-secondary">
          <tr>
            <th className="px-4 py-3 font-medium">
              {t("servers.files.labels.name", { defaultValue: "Name" })}
            </th>
            <th className="px-3 py-3 font-medium">
              {t("servers.files.labels.size", { defaultValue: "Size" })}
            </th>
            <th className="px-3 py-3 font-medium">
              {t("servers.files.labels.modified", {
                defaultValue: "Modified",
              })}
            </th>
            <th className="px-4 py-3 text-right font-medium">
              {t("servers.files.labels.actions", {
                defaultValue: "Actions",
              })}
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border-subtle">
          {entries.map((entry) => (
            <tr
              key={entry.path}
              onContextMenu={(event) => {
                event.preventDefault();
                openContextMenu(entry, event.clientX, event.clientY);
              }}
              onDoubleClick={() => {
                if (entry.kind === "folder") {
                  navigate(entry.path);
                } else {
                  openEditor(entry);
                }
              }}
              className={`transition-colors hover:bg-white/[0.04] ${
                selectedPaths.includes(entry.path) ? "bg-primary/10" : ""
              }`}
            >
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={(event) =>
                    selectEntry(
                      entry.path,
                      event.ctrlKey || event.metaKey,
                      event.shiftKey,
                    )
                  }
                  className="flex items-center gap-3 text-left text-text-primary hover:text-primary"
                >
                  {entry.kind === "folder" ? (
                    <Folder
                      size={18}
                      aria-hidden="true"
                      className="shrink-0 text-amber-400"
                    />
                  ) : (
                    (() => {
                      const EntryIcon = getEntryIcon(entry, binaryFiles);
                      return (
                        <EntryIcon
                          size={18}
                          aria-hidden="true"
                          className="shrink-0 text-text-secondary"
                        />
                      );
                    })()
                  )}
                  <span className="break-all">{entry.name}</span>
                  {explorer.scope !== "current" && (
                    <span
                      className="block max-w-56 truncate text-xs text-text-secondary"
                      title={entry.path}
                    >
                      {getParent(entry.path)}
                    </span>
                  )}
                </button>
              </td>

              <td className="px-3 py-3 text-text-secondary">
                {entry.size ?? "—"}
              </td>
              <td className="px-3 py-3 text-text-secondary">
                {entry.modified}
              </td>
              <td className="px-4 py-3 text-right">
                <div className="flex items-center justify-end gap-1">
                  {explorer.scope !== "current" && (
                    <button
                      type="button"
                      title={t("servers.files.explorer.goToFolder", {
                        defaultValue: "Go to containing folder",
                      })}
                      aria-label={`${t("servers.files.explorer.goToFolder", { defaultValue: "Go to containing folder" })}: ${entry.name}`}
                      onClick={() => navigate(getParent(entry.path))}
                      className="rounded-lg px-2 py-1 text-xs text-primary hover:bg-white/10"
                    >
                      ↗
                    </button>
                  )}
                  <button
                    type="button"
                    title={
                      favorites.includes(entry.path)
                        ? t("servers.files.explorer.removeFavorite", {
                            defaultValue: "Remove favorite",
                          })
                        : t("servers.files.explorer.addFavorite", {
                            defaultValue: "Add favorite",
                          })
                    }
                    aria-label={`${t(favorites.includes(entry.path) ? "servers.files.explorer.removeFavorite" : "servers.files.explorer.addFavorite")}: ${entry.name}`}
                    aria-pressed={favorites.includes(entry.path)}
                    onClick={() => toggleFavorite(entry.path)}
                    className={`rounded-lg px-2 py-1 text-lg hover:bg-white/10 ${favorites.includes(entry.path) ? "text-amber-400" : "text-text-secondary"}`}
                  >
                    {favorites.includes(entry.path) ? "★" : "☆"}
                  </button>
                  <button
                    type="button"
                    aria-label={t("servers.files.panelUi.actionsFor", {
                      name: entry.name,
                    })}
                    aria-expanded={contextMenu?.path === entry.path}
                    onClick={(event) => {
                      if (contextMenu?.path === entry.path) {
                        setContextMenu(null);
                        return;
                      }

                      const rect = event.currentTarget.getBoundingClientRect();

                      openContextMenu(
                        entry,
                        rect.right - MENU_WIDTH,
                        rect.bottom + 6,
                      );
                    }}
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-white/10 hover:text-text-primary"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {entries.length === 0 && (
        <div className="px-6 py-16 text-center text-sm text-text-secondary">
          {isDemoMode
            ? t("servers.files.labels.emptyFolder", {
                defaultValue: "No matching files in this directory.",
              })
            : t("servers.files.notConnected", {
                defaultValue:
                  "File manager is not connected to the server API yet.",
              })}
        </div>
      )}
    </div>
  );
}
