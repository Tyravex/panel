import {
  Download,
  Eye,
  File,
  FileCode2,
  Folder,
  Pencil,
  Trash2,
} from "lucide-react";
import type { useDemoFileExplorer } from "../hooks/useDemoFileExplorer";
import { getEntryIcon } from "../utils/files/icons";
import { isEditableFile } from "../utils/files/validation";

type Props = { onOpenUploads?: () => void } & Pick<
  ReturnType<typeof useDemoFileExplorer>,
  | "selected"
  | "binaryFiles"
  | "t"
  | "openEditor"
  | "openPreview"
  | "canDownload"
  | "downloadEntry"
  | "openDialog"
  | "deleteEntry"
> & { isDemoMode: boolean };
export function DemoFileDetails({
  selected,
  binaryFiles,
  t,
  openEditor,
  openPreview,
  canDownload,
  downloadEntry,
  isDemoMode,
  openDialog,
  deleteEntry,
  onOpenUploads,
}: Props) {
  return (
    <aside className="rounded-2xl border border-border-subtle bg-surface p-6">
      {selected ? (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-3 border-b border-border-subtle pb-5 text-center">
            {selected.kind === "folder" ? (
              <Folder size={48} aria-hidden="true" className="text-amber-400" />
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
                    : t("servers.files.panelUi.tooltips.downloadUnavailable")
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
  );
}
