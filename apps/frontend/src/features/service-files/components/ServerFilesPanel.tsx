import { MENU_WIDTH } from "../demo/explorer.constants";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Eye,
  File,
  FileCode2,
  FilePlus,
  Folder,
  FolderPlus,
  Info,
  MoreHorizontal,
  PackageOpen,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useDemoFileExplorer } from "../hooks/useDemoFileExplorer";

import { ServerFileEditor } from "./ServerFileEditor";
import type { UploadTransfer as WidgetUploadTransfer } from "../types/file-transfer.types";
import { FilesBreadcrumbs } from "./files/FilesBreadcrumbs";
import { FilesContextMenu } from "./files/FilesContextMenu";
import { FilesDialogs } from "./files/FilesDialogs";
import { FilesExplorerFilters } from "./files/FilesExplorerFilters";
import { FilesHistory } from "./files/FilesHistory";
import { FilesPreview } from "./files/FilesPreview";
import { FilesSelectionToolbar } from "./files/FilesSelectionToolbar";

import { getEntryIcon } from "../utils/files/icons";
import { getParent, isWithin } from "../utils/files/paths";
import { isEditableFile } from "../utils/files/validation";

type Props = {
  isDemoMode: boolean;
  onOpenUploads?: () => void;
  onTransfersChange?: (transfers: WidgetUploadTransfer[]) => void;
};

export const ServerFilesPanel = ({
  isDemoMode,
  onOpenUploads,
  onTransfersChange,
}: Props) => {
  const {
    editingEntry,
    binaryFiles,
    fileContents,
    saveFileContent,
    setEditingPath,
    panelRef,
    t,
    setIsDraggingFiles,
    uploadDroppedItems,
    isDraggingFiles,
    directory,
    clipboardError,
    setClipboardError,
    clipboard,
    pasteSelection,
    setClipboard,
    zipError,
    setZipError,
    zipSuccess,
    uploadSuccess,
    setUploadSuccess,
    uploadError,
    setUploadError,
    uploadInputRef,
    uploadFiles,
    folderInputRef,
    openDialog,
    setSearch,
    setSelectedPath,
    setContextMenu,
    search,
    navigate,
    explorer,
    favorites,
    updateExplorer,
    entries,
    resetExplorer,
    selectedPaths,
    openBulkTransfer,
    setDeleteTarget,
    setBulkDeletePaths,
    selectedRoots,
    setSelectedPaths,
    setSelectionAnchor,
    zipBusy,
    archiveSelection,
    demoEntries,
    extractSelection,
    openContextMenu,
    openEditor,
    selectEntry,
    toggleFavorite,
    contextMenu,
    selected,
    openPreview,
    canDownload,
    downloadEntry,
    deleteEntry,
    historyItems,
    canUndo,
    canRedo,
    restoreHistory,
    menuEntry,
    menuRef,
    openTransferDialog,
    previewEntry,
    setPreviewPath,
    dialog,
    dialogName,
    dialogError,
    deleteTarget,
    bulkDeletePaths,
    transferDialog,
    transferDestination,
    transferError,
    setDialog,
    setDialogName,
    setDialogError,
    submitDialog,
    confirmDelete,
    setTransferDialog,
    setTransferDestination,
    setTransferError,
    submitTransfer,
  } = useDemoFileExplorer({ isDemoMode, onOpenUploads, onTransfersChange });
  if (
    editingEntry &&
    isEditableFile(editingEntry) &&
    !binaryFiles[editingEntry.path]
  ) {
    return (
      <div className="space-y-4">
        <ServerFileEditor
          key={editingEntry.path}
          fileName={editingEntry.name}
          filePath={editingEntry.path}
          initialContent={fileContents[editingEntry.path] ?? ""}
          isDemoMode={isDemoMode}
          onSave={(content) => saveFileContent(editingEntry.path, content)}
          onBack={() => setEditingPath(null)}
        />
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      tabIndex={0}
      aria-label={t("servers.files.panelUi.fileManager")}
      className="relative space-y-4"
      onDragEnter={(event) => {
        if (
          !isDemoMode ||
          !Array.from(event.dataTransfer.types).includes("Files")
        )
          return;
        event.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragOver={(event) => {
        if (
          !isDemoMode ||
          !Array.from(event.dataTransfer.types).includes("Files")
        )
          return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        if (!isDemoMode) return;
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setIsDraggingFiles(false);
        }
      }}
      onDrop={(event) => {
        if (
          !isDemoMode ||
          !Array.from(event.dataTransfer.types).includes("Files")
        )
          return;
        event.preventDefault();
        setIsDraggingFiles(false);
        void uploadDroppedItems(event.dataTransfer);
      }}
    >
      {isDemoMode && isDraggingFiles && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center rounded-2xl border-2 border-primary bg-slate-950/85 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 p-6 text-center">
            <Upload size={36} className="text-primary" aria-hidden="true" />
            <span className="text-lg font-semibold text-text-primary">
              {t("servers.files.panelUi.upload.dropToUpload")}
            </span>
            <span className="text-sm text-text-secondary">
              {t("servers.files.panelUi.upload.dropDetails", { directory })}
            </span>
          </div>
        </div>
      )}
      {isDemoMode && (
        <div className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-text-secondary">
          <Info
            size={17}
            className="mt-0.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          {t("servers.files.demoNotice", {
            defaultValue:
              "Demo filesystem. Changes are temporary and are not written to the server.",
          })}
        </div>
      )}

      {clipboardError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400"
        >
          {clipboardError}
          <button
            type="button"
            onClick={() => setClipboardError("")}
            className="ml-3 underline"
          >
            {t("servers.files.panelUi.clipboard.dismiss")}
          </button>
        </div>
      )}

      {clipboard && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"
        >
          <span>
            {t(
              clipboard.action === "copy"
                ? "servers.files.panelUi.clipboard.copied"
                : "servers.files.panelUi.clipboard.cut",
              { count: clipboard.paths.length },
            )}
            {" · "}
            {t("servers.files.panelUi.clipboard.pasteHint")}
          </span>

          <button
            type="button"
            onClick={pasteSelection}
            className="rounded-lg border border-border-subtle px-3 py-1 hover:bg-white/5"
          >
            {t("servers.files.panelUi.clipboard.pasteHere")}
          </button>

          <button
            type="button"
            onClick={() => setClipboard(null)}
            className="ml-auto underline"
          >
            {t("servers.files.panelUi.clipboard.clear")}
          </button>
        </div>
      )}
      {zipError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400"
        >
          {zipError}
          <button
            type="button"
            onClick={() => setZipError("")}
            className="ml-3 underline"
          >
            {t("servers.files.zip.dismiss", { defaultValue: "Dismiss" })}
          </button>
        </div>
      )}
      {zipSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400"
        >
          {zipSuccess}
        </div>
      )}
      {uploadSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400"
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          {uploadSuccess}
          <button
            type="button"
            onClick={() => setUploadSuccess("")}
            aria-label={t("servers.files.panelUi.upload.dismissSuccess")}
            className="ml-auto"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {uploadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400"
        >
          <AlertCircle
            size={17}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span className="whitespace-pre-line">{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError("")}
            aria-label={t("servers.files.panelUi.upload.dismissErrors")}
            className="ml-auto"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(270px,0.9fr)]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
          <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle p-3">
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              className="hidden"
              aria-label={t("servers.files.panelUi.upload.selectFiles")}
              onChange={(event) => {
                if (event.target.files) void uploadFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={!isDemoMode}
              onClick={() => uploadInputRef.current?.click()}
              title={
                isDemoMode
                  ? t("servers.files.panelUi.tooltips.uploadDemo")
                  : t("servers.files.panelUi.tooltips.uploadUnavailable")
              }
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={16} aria-hidden="true" />
              {t("servers.files.actions.uploadFiles", {
                defaultValue: "Upload",
              })}
            </button>

            <input
              ref={(element) => {
                folderInputRef.current = element;
                if (element) element.setAttribute("webkitdirectory", "");
              }}
              type="file"
              multiple
              className="hidden"
              aria-label={t("servers.files.panelUi.upload.selectFolder")}
              onChange={(event) => {
                if (event.target.files) uploadFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={!isDemoMode}
              onClick={() => folderInputRef.current?.click()}
              title={
                isDemoMode
                  ? t("servers.files.panelUi.tooltips.uploadFolderDemo")
                  : t("servers.files.panelUi.tooltips.uploadUnavailable")
              }
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FolderPlus size={16} aria-hidden="true" />
              {t("servers.files.panelUi.upload.folder")}
            </button>

            <button
              type="button"
              disabled={!isDemoMode}
              onClick={() => openDialog("new-file")}
              title={
                isDemoMode
                  ? t("servers.files.panelUi.tooltips.createFile")
                  : t("servers.files.panelUi.tooltips.fileUnavailable")
              }
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FilePlus size={16} aria-hidden="true" />
              {t("servers.files.actions.newFile", {
                defaultValue: "New File",
              })}
            </button>

            <button
              type="button"
              disabled={!isDemoMode}
              onClick={() => openDialog("new-folder")}
              title={
                isDemoMode
                  ? t("servers.files.panelUi.tooltips.createFolder")
                  : t("servers.files.panelUi.tooltips.fileUnavailable")
              }
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FolderPlus size={16} aria-hidden="true" />
              {t("servers.files.actions.newFolder", {
                defaultValue: "New Folder",
              })}
            </button>

            <button
              type="button"
              disabled={!isDemoMode}
              onClick={() => {
                setSearch("");
                setSelectedPath(null);
                setContextMenu(null);
              }}
              title={
                isDemoMode
                  ? t("servers.files.panelUi.tooltips.refreshDemo")
                  : t("servers.files.panelUi.tooltips.fileUnavailable")
              }
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={16} aria-hidden="true" />
              {t("dashboard.servers.refresh", {
                defaultValue: "Refresh",
              })}
            </button>

            <div className="relative ml-auto min-w-[160px] flex-1 sm:max-w-60">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
              />
              <input
                aria-label={t("servers.files.panelUi.searchFiles")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("servers.files.actions.search", {
                  defaultValue: "Search files...",
                })}
                className="w-full rounded-lg border border-border-subtle bg-slate-950/30 py-2 pl-9 pr-3 text-sm text-text-primary outline-none focus:border-primary"
              />
            </div>
          </div>

          <FilesBreadcrumbs directory={directory} onNavigate={navigate} />
          {isDemoMode && (
            <FilesExplorerFilters
              options={{ ...explorer, directory, query: search, favorites }}
              onChange={updateExplorer}
              count={entries.length}
              onReset={resetExplorer}
            />
          )}

          {isDemoMode && selectedPaths.length > 0 && (
            <FilesSelectionToolbar
              count={selectedPaths.length}
              onMove={() => openBulkTransfer("move")}
              onCopy={() => openBulkTransfer("copy")}
              onDelete={() => {
                setDeleteTarget(null);
                setBulkDeletePaths([...selectedRoots]);
              }}
              onClear={() => {
                setSelectedPaths([]);
                setSelectedPath(null);
                setSelectionAnchor(null);
              }}
            />
          )}

          {isDemoMode && selectedRoots.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-3 py-2">
              <button
                type="button"
                disabled={zipBusy}
                onClick={() => void archiveSelection(false)}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:opacity-50"
              >
                <Archive size={16} aria-hidden="true" />
                {t("servers.files.zip.compress", {
                  defaultValue: "Compress to ZIP",
                })}
              </button>
              <button
                type="button"
                disabled={zipBusy}
                onClick={() => void archiveSelection(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:opacity-50"
              >
                <Download size={16} aria-hidden="true" />
                {t("servers.files.zip.download", {
                  defaultValue: "Download as ZIP",
                })}
              </button>
              {selectedRoots.length === 1 &&
                demoEntries.some(
                  (entry) =>
                    entry.path === selectedRoots[0] &&
                    entry.kind === "file" &&
                    entry.name.toLowerCase().endsWith(".zip"),
                ) && (
                  <button
                    type="button"
                    disabled={zipBusy}
                    onClick={() => void extractSelection()}
                    className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:opacity-50"
                  >
                    <PackageOpen size={16} aria-hidden="true" />
                    {t("servers.files.zip.extract", {
                      defaultValue: "Extract here",
                    })}
                  </button>
                )}
              {zipBusy && (
                <span role="status" className="text-xs text-text-secondary">
                  {t("servers.files.zip.processing", {
                    defaultValue: "Processing ZIP...",
                  })}
                </span>
              )}
            </div>
          )}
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

                            const rect =
                              event.currentTarget.getBoundingClientRect();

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
        </section>

        <aside className="rounded-2xl border border-border-subtle bg-surface p-6">
          {selected ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-3 border-b border-border-subtle pb-5 text-center">
                {selected.kind === "folder" ? (
                  <Folder
                    size={48}
                    aria-hidden="true"
                    className="text-amber-400"
                  />
                ) : (
                  (() => {
                    const EntryIcon = getEntryIcon(selected, binaryFiles);
                    return (
                      <EntryIcon
                        size={48}
                        aria-hidden="true"
                        className="text-primary"
                      />
                    );
                  })()
                )}
                <h3 className="break-all font-semibold text-text-primary">
                  {selected.name}
                </h3>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-text-secondary">
                    {t("servers.files.panelUi.details.type")}
                  </dt>
                  <dd className="text-text-primary">
                    {t(
                      selected.kind === "folder"
                        ? "servers.files.panelUi.details.folder"
                        : "servers.files.panelUi.details.file",
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-text-secondary">
                    {t("servers.files.panelUi.details.size")}
                  </dt>
                  <dd className="text-text-primary">{selected.size ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-text-secondary">
                    {t("servers.files.panelUi.details.modified")}
                  </dt>
                  <dd className="text-text-primary">{selected.modified}</dd>
                </div>
              </dl>

              <div className="space-y-2">
                {isEditableFile(selected) && !binaryFiles[selected.path] && (
                  <button
                    type="button"
                    onClick={() => openEditor(selected)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
                  >
                    <FileCode2 size={16} aria-hidden="true" />
                    {t("servers.files.panelUi.buttons.edit")}
                  </button>
                )}

                {selected.kind === "file" && (
                  <button
                    type="button"
                    onClick={() => openPreview(selected)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/20"
                  >
                    <Eye size={16} aria-hidden="true" />
                    {t("servers.files.preview.open", {
                      defaultValue: "Preview",
                    })}
                  </button>
                )}

                {selected.kind === "file" && (
                  <button
                    type="button"
                    disabled={!canDownload(selected)}
                    title={
                      canDownload(selected)
                        ? t("servers.files.panelUi.tooltips.downloadDemo")
                        : t(
                            "servers.files.panelUi.tooltips.downloadUnavailable",
                          )
                    }
                    onClick={() => downloadEntry(selected)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download size={16} aria-hidden="true" />
                    {t("servers.files.panelUi.buttons.download")}
                  </button>
                )}

                <button
                  type="button"
                  disabled={!isDemoMode}
                  onClick={() => openDialog("rename", selected.path)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:opacity-50"
                >
                  <Pencil size={16} aria-hidden="true" />
                  {t("servers.files.panelUi.buttons.rename")}
                </button>

                <button
                  type="button"
                  disabled={!isDemoMode}
                  onClick={() => deleteEntry(selected)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/30 px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {t("servers.files.panelUi.buttons.delete")}
                </button>
              </div>

              <p className="text-xs text-text-secondary">
                {t("servers.files.panelUi.demoMetadata")}
              </p>
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
              <File
                size={48}
                aria-hidden="true"
                className="text-text-secondary/60"
              />
              <h3 className="font-medium text-text-primary">
                {t("servers.files.noSelection", {
                  defaultValue: "No file selected",
                })}
              </h3>
              <p className="text-sm text-text-secondary">
                {t("servers.files.selectHint", {
                  defaultValue: "Select a file to view its details.",
                })}
              </p>
            </div>
          )}

          {onOpenUploads && (
            <button
              type="button"
              onClick={onOpenUploads}
              className="mt-5 w-full rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary hover:text-primary"
            >
              {t("servers.files.panelUi.openTransfers")}
            </button>
          )}
        </aside>
      </div>

      {isDemoMode && (
        <FilesHistory
          items={historyItems}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={() => restoreHistory("undo")}
          onRedo={() => restoreHistory("redo")}
        />
      )}

      {contextMenu && menuEntry && (
        <FilesContextMenu
          menuRef={menuRef}
          position={contextMenu}
          entry={menuEntry}
          canEdit={isEditableFile(menuEntry) && !binaryFiles[menuEntry.path]}
          canDownload={canDownload(menuEntry)}
          onOpen={() => navigate(menuEntry.path)}
          onEdit={() => openEditor(menuEntry)}
          onDetails={() => {
            setSelectedPath(menuEntry.path);
            setContextMenu(null);
          }}
          onRename={() => openDialog("rename", menuEntry.path)}
          onMove={() => openTransferDialog("move", menuEntry)}
          onCopy={() => openTransferDialog("copy", menuEntry)}
          onDownload={() => downloadEntry(menuEntry)}
          onDelete={() => deleteEntry(menuEntry)}
        />
      )}

      {previewEntry && (
        <FilesPreview
          entry={previewEntry}
          text={
            Object.prototype.hasOwnProperty.call(
              fileContents,
              previewEntry.path,
            )
              ? fileContents[previewEntry.path]
              : undefined
          }
          binary={binaryFiles[previewEntry.path]}
          onClose={() => setPreviewPath(null)}
          onDownload={() => downloadEntry(previewEntry)}
        />
      )}

      <FilesDialogs
        dialog={dialog}
        dialogName={dialogName}
        dialogError={dialogError}
        deleteTarget={deleteTarget}
        bulkDeletePaths={bulkDeletePaths}
        transferDialog={transferDialog}
        transferDestination={transferDestination}
        transferError={transferError}
        transferSourcePath={
          demoEntries.find((entry) => entry.path === transferDialog?.sourcePath)
            ?.path ??
          transferDialog?.sourcePath ??
          ""
        }
        transferFolders={[
          {
            path: "/",
            name: t("servers.files.actions.goToRoot", {
              defaultValue: "Root directory (/)",
            }),
          },
          ...demoEntries
            .filter((entry) => entry.kind === "folder")
            .filter(
              (entry) =>
                !(
                  transferDialog?.sourcePaths ??
                  (transferDialog ? [transferDialog.sourcePath] : [])
                ).some((path) => isWithin(entry.path, path)),
            )
            .map((entry) => ({ path: entry.path, name: entry.path })),
        ]}
        onCloseName={() => setDialog(null)}
        onNameChange={setDialogName}
        onClearNameError={() => setDialogError("")}
        onSubmitName={submitDialog}
        onCloseDelete={() => {
          setDeleteTarget(null);
          setBulkDeletePaths([]);
        }}
        onConfirmDelete={confirmDelete}
        onCloseTransfer={() => setTransferDialog(null)}
        onDestinationChange={setTransferDestination}
        onClearTransferError={() => setTransferError("")}
        onSubmitTransfer={submitTransfer}
      />
    </div>
  );
};
