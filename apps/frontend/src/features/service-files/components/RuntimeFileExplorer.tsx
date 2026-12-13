import { useServicePermission } from "@/features/services/access/ServiceAccessContext";
import { workspaceError } from "@/features/services/workspace/lib/workspaceError";
import {
  Archive,
  ClipboardPaste,
  Download,
  FilePlus,
  FolderPlus,
  PackageOpen,
  Redo2,
  RefreshCw,
  Search,
  Undo2,
  Upload,
} from "lucide-react";
import { type MouseEvent } from "react";
import { RuntimeFileDialog } from "../runtime/RuntimeFileDialog";
import { RUNTIME_DRAG_TYPE } from "../runtime/runtimeFiles";
import { RuntimeFilesTable } from "../runtime/RuntimeFilesTable";
import { useRuntimeFileExplorer } from "../runtime/useRuntimeFileExplorer";
import { formatBytes } from "../utils/files/format";
import { getParent } from "../utils/files/paths";
import { FilesBreadcrumbs } from "./files/FilesBreadcrumbs";
import { FilesContextMenu } from "./files/FilesContextMenu";
import { FilesExplorerFilters } from "./files/FilesExplorerFilters";
import { FilesPreview } from "./files/FilesPreview";
import { FilesSelectionToolbar } from "./files/FilesSelectionToolbar";
import { FileTransferWidget } from "./FileTransferWidget";
export function RuntimeFileExplorer({ serviceId }: { serviceId: string }) {
  const canWrite = useServicePermission("service:files:write");
  const {
    initialFilters,
    container,
    dropTarget,
    directory,
    dragOver,
    drop,
    setDropTarget,
    tr,
    button,
    queue,
    setName,
    setDialog,
    entries,
    input,
    folderInput,
    v,
    query,
    go,
    search,
    setSearch,
    selection,
    clipboard,
    paste,
    undo,
    undoMove,
    redo,
    options,
    setFilters,
    selected,
    open,
    name,
    notice,
    t,
    favorites,
    setFavorites,
    setContext,
    upload,
    dialog,
    destination,
    raw,
    setDestination,
    submit,
    context,
    menu,
    navigate,
    preview,
    setPreview,
  } = useRuntimeFileExplorer(serviceId);
  return (
    <div ref={container} tabIndex={-1}>
      <section
        className={`overflow-hidden rounded-2xl border bg-surface ${dropTarget === directory ? "border-primary" : "border-border-subtle"}`}
        onDragOver={(event) => dragOver(directory, event)}
        onDrop={(event) => {
          void drop(directory, event);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node))
            setDropTarget(null);
        }}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-4">
          <h2 className="font-semibold">{tr("files")}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={queue.busy || !canWrite}
              onClick={() => {
                setName("");
                setDialog({ kind: "file", entries: [] });
              }}
            >
              <FilePlus size={16} />
              {tr("newFile")}
            </button>
            <button
              className={button}
              disabled={queue.busy || !canWrite}
              onClick={() => {
                setName("");
                setDialog({ kind: "folder", entries: [] });
              }}
            >
              <FolderPlus size={16} />
              {tr("newFolder")}
            </button>
            <button
              className={button}
              disabled={queue.busy || !canWrite}
              onClick={() => input.current?.click()}
            >
              <Upload size={16} />
              {tr("upload")}
            </button>
            <button
              className={button}
              disabled={queue.busy || !canWrite}
              onClick={() => folderInput.current?.click()}
            >
              <FolderPlus size={16} />
              {v("uploadFolder")}
            </button>
            <button
              className={button}
              disabled={queue.busy || query.isFetching}
              aria-label={tr("refresh")}
              onClick={() => {
                void query.refetch();
              }}
            >
              <RefreshCw size={16} />
            </button>
            <button className={button} onClick={() => queue.setOpen(true)}>
              {v("transfersTitle")}
            </button>
          </div>
        </header>
        <p className="px-4 py-3 text-xs text-text-secondary">{v("note")}</p>
        <p className="px-4 pb-3 text-xs text-text-secondary">
          {v("zipDropHint")}
        </p>
        <FilesBreadcrumbs
          directory={directory}
          onNavigate={go}
          onDragOver={dragOver}
          onDrop={(path, event) => {
            void drop(path, event);
          }}
        />
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-3">
          <label className="flex min-w-40 flex-1 items-center gap-2">
            <Search size={16} />
            <input
              aria-label={tr("search")}
              placeholder={tr("search")}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                selection.setSelectedPaths([]);
              }}
              className="w-full bg-transparent p-2 outline-none"
            />
          </label>
          <button
            className={button}
            disabled={queue.busy || !canWrite || !clipboard}
            onClick={() => {
              void paste();
            }}
          >
            <ClipboardPaste size={16} />
            {v("paste")}
          </button>
          <button
            className={button}
            title={v("undoHint")}
            disabled={queue.busy || !canWrite || !undo.length}
            onClick={() => {
              void undoMove();
            }}
          >
            <Undo2 size={16} />
            {v("undo")}
          </button>
          <button
            className={button}
            title={v("undoHint")}
            disabled={queue.busy || !canWrite || !redo.length}
            onClick={() => {
              void undoMove(true);
            }}
          >
            <Redo2 size={16} />
            {v("redo")}
          </button>
        </div>
        <fieldset disabled={queue.busy}>
          <FilesExplorerFilters
            options={options}
            onChange={(patch) => {
              setFilters((previous) => ({ ...previous, ...patch }));
              selection.setSelectedPaths([]);
            }}
            count={entries.length}
            onReset={() => {
              setFilters({ ...initialFilters });
              setSearch("");
              selection.setSelectedPaths([]);
            }}
          />
        </fieldset>
        {selected.length > 0 && (
          <fieldset disabled={queue.busy}>
            <FilesSelectionToolbar
              count={selected.length}
              readOnly={!canWrite}
              onMove={() => open("move")}
              onCopy={() => open("copy")}
              onDelete={() => open("remove")}
              onClear={() => selection.setSelectedPaths([])}
            />
            <div className="flex flex-wrap gap-2 border-b border-border-subtle p-3">
              <button
                disabled={!canWrite}
                className={button}
                onClick={() => open("archive")}
              >
                <Archive size={16} />
                {v("archive")}
              </button>
              <button
                className={button}
                disabled={!canWrite || selected.some((entry) => entry.symlink)}
                onClick={() => {
                  open("archive");
                  setDialog((previous) =>
                    previous ? { ...previous, downloadAfter: true } : previous,
                  );
                }}
              >
                <Download size={16} />
                {v("archiveDownload")}
              </button>
              <button
                className={button}
                disabled={
                  !canWrite ||
                  selected.length !== 1 ||
                  !selected[0].name.toLowerCase().endsWith(".zip")
                }
                onClick={() => open("extract")}
              >
                <PackageOpen size={16} />
                {v("extract")}
              </button>
              <button
                className={button}
                onClick={() => open("download")}
                disabled={selected.some(
                  (entry) => entry.kind !== "file" || entry.symlink,
                )}
              >
                <Download size={16} />
                {tr("download")}
              </button>
            </div>
          </fieldset>
        )}
        {notice && (
          <p role="status" className="px-4 py-2 text-xs text-primary">
            {notice}
          </p>
        )}
        {(queue.error || query.isError) && (
          <p role="alert" className="p-4 text-status-danger">
            {queue.error || workspaceError(query.error, t)}
          </p>
        )}
        {query.isPending && (
          <p role="status" className="p-4">
            {t("common.loading")}
          </p>
        )}
        <RuntimeFilesTable
          serviceId={serviceId}
          entries={entries}
          selected={selection.selectedPaths}
          favorites={favorites}
          busy={queue.busy}
          dropTarget={dropTarget}
          onSelect={(...args) => {
            if (!queue.busy) selection.selectEntry(...args);
          }}
          onAll={() =>
            selection.setSelectedPaths(
              entries.every((entry) =>
                selection.selectedPaths.includes(entry.path),
              )
                ? []
                : entries.map((entry) => entry.path),
            )
          }
          onNavigate={go}
          onAction={open}
          onFavorite={(path) =>
            setFavorites((previous) =>
              previous.includes(path)
                ? previous.filter((item) => item !== path)
                : [...previous, path],
            )
          }
          onMenu={(entry, event: MouseEvent) => {
            event.preventDefault();
            setContext({
              entry,
              x: Math.max(
                8,
                Math.min(
                  event.clientX ||
                    event.currentTarget.getBoundingClientRect().left,
                  window.innerWidth - 220,
                ),
              ),
              y: Math.max(
                8,
                Math.min(
                  event.clientY ||
                    event.currentTarget.getBoundingClientRect().bottom,
                  window.innerHeight - 370,
                ),
              ),
            });
          }}
          onDragStart={(entry, event) => {
            if (!canWrite || queue.busy || entry.symlink) {
              event.preventDefault();
              return;
            }
            const sources = selection.selectedPaths.includes(entry.path)
              ? selected
              : [entry];
            event.dataTransfer.setData(
              RUNTIME_DRAG_TYPE,
              JSON.stringify({
                serviceId,
                paths: sources.map((entry) => entry.path),
              }),
            );
            event.dataTransfer.effectAllowed = "copyMove";
          }}
          onDragEnd={() => setDropTarget(null)}
          onDragOver={dragOver}
          onDrop={(path, event) => {
            void drop(path, event);
          }}
        />
        {!query.isPending && !query.isError && !entries.length && (
          <p className="p-6 text-center text-text-secondary">{tr("empty")}</p>
        )}
        <input
          ref={input}
          aria-label={tr("upload")}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void upload(files);
          }}
        />
        <input
          ref={folderInput}
          aria-label={v("uploadFolder")}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void upload(files);
          }}
        />
        <RuntimeFileDialog
          dialog={dialog}
          name={name}
          destination={destination}
          error={queue.error}
          busy={queue.busy}
          folders={Array.from(
            new Set([
              "/",
              directory,
              getParent(directory),
              ...raw
                .filter((entry) => entry.kind === "folder" && !entry.symlink)
                .map((entry) => entry.path),
            ]),
          )}
          onName={setName}
          onDestination={setDestination}
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            void submit();
          }}
        />
        {context && (
          <FilesContextMenu
            runtime
            menuRef={menu}
            position={{ path: context.entry.path, x: context.x, y: context.y }}
            entry={context.entry}
            canEdit={
              canWrite &&
              context.entry.kind === "file" &&
              !context.entry.symlink
            }
            canDownload={
              context.entry.kind === "file" && !context.entry.symlink
            }
            onOpen={() => go(context.entry.path)}
            onEdit={() =>
              navigate(
                `/services/${serviceId}/files/edit?path=${encodeURIComponent(context.entry.path)}`,
              )
            }
            onDetails={() => open("details", [context.entry])}
            onRename={() => open("rename", [context.entry])}
            onMove={() => open("move", [context.entry])}
            onCopy={() => open("copy", [context.entry])}
            onDownload={() => open("download", [context.entry])}
            onDelete={() => open("remove", [context.entry])}
          />
        )}
        {preview && (
          <FilesPreview
            entry={{ ...preview.entry, size: formatBytes(preview.entry.bytes) }}
            binary={preview.binary}
            onClose={() => setPreview(null)}
            onDownload={() => open("download", [preview.entry])}
          />
        )}
      </section>
      <FileTransferWidget
        demo={false}
        title={v("transfersTitle")}
        transfers={queue.transfers}
        open={queue.open}
        onClose={() => queue.setOpen(false)}
        onRemoveTransfer={queue.removeTransfer}
        onClearFinished={queue.clearFinished}
      />
    </div>
  );
}
