import { FilePlus, FolderPlus, RefreshCw, Search, Upload } from "lucide-react";
import type { useDemoFileExplorer } from "../hooks/useDemoFileExplorer";

type Props = Pick<
  ReturnType<typeof useDemoFileExplorer>,
  | "uploadInputRef"
  | "t"
  | "uploadFiles"
  | "folderInputRef"
  | "openDialog"
  | "setSearch"
  | "setSelectedPath"
  | "setContextMenu"
  | "search"
> & { isDemoMode: boolean };
export function DemoFilesToolbar({
  uploadInputRef,
  t,
  uploadFiles,
  isDemoMode,
  folderInputRef,
  openDialog,
  setSearch,
  setSelectedPath,
  setContextMenu,
  search,
}: Props) {
  return (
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
  );
}
