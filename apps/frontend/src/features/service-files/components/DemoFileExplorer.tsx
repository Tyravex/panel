import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Info,
  PackageOpen,
  Upload,
  X,
} from "lucide-react";
import { useDemoFileExplorer } from "../hooks/useDemoFileExplorer";
import { DemoFileDetails } from "./DemoFileDetails";
import { DemoFilesTable } from "./DemoFilesTable";
import { DemoFilesToolbar } from "./DemoFilesToolbar";

import type { UploadTransfer as WidgetUploadTransfer } from "../types/file-transfer.types";
import { FilesBreadcrumbs } from "./files/FilesBreadcrumbs";
import { FilesContextMenu } from "./files/FilesContextMenu";
import { FilesDialogs } from "./files/FilesDialogs";
import { FilesExplorerFilters } from "./files/FilesExplorerFilters";
import { FilesHistory } from "./files/FilesHistory";
import { FilesPreview } from "./files/FilesPreview";
import { FilesSelectionToolbar } from "./files/FilesSelectionToolbar";
import { ServiceFileEditor } from "./ServiceFileEditor";

import { isWithin } from "../utils/files/paths";
import { isEditableFile } from "../utils/files/validation";

type Props = {
  isDemoMode: boolean;
  onOpenUploads?: () => void;
  onTransfersChange?: (transfers: WidgetUploadTransfer[]) => void;
};

export const DemoFileExplorer = ({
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
        <ServiceFileEditor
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
          <DemoFilesToolbar
            uploadInputRef={uploadInputRef}
            t={t}
            uploadFiles={uploadFiles}
            isDemoMode={isDemoMode}
            folderInputRef={folderInputRef}
            openDialog={openDialog}
            setSearch={setSearch}
            setSelectedPath={setSelectedPath}
            setContextMenu={setContextMenu}
            search={search}
          />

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
          <DemoFilesTable
            t={t}
            entries={entries}
            openContextMenu={openContextMenu}
            navigate={navigate}
            openEditor={openEditor}
            selectedPaths={selectedPaths}
            selectEntry={selectEntry}
            binaryFiles={binaryFiles}
            explorer={explorer}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            contextMenu={contextMenu}
            setContextMenu={setContextMenu}
            isDemoMode={isDemoMode}
          />
        </section>

        <DemoFileDetails
          onOpenUploads={onOpenUploads}
          selected={selected}
          binaryFiles={binaryFiles}
          t={t}
          openEditor={openEditor}
          openPreview={openPreview}
          canDownload={canDownload}
          downloadEntry={downloadEntry}
          isDemoMode={isDemoMode}
          openDialog={openDialog}
          deleteEntry={deleteEntry}
        />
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
