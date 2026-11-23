import type { RuntimeFile } from "@/features/services/workspace/api/workspaceApi";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useTranslation } from "react-i18next";
import type { RuntimeAction } from "./RuntimeFilesTable";
export interface RuntimeDialog {
  kind: RuntimeAction | "file" | "folder";
  entries: RuntimeFile[];
  downloadAfter?: boolean;
}
export function RuntimeFileDialog({
  dialog,
  name,
  destination,
  error,
  busy,
  folders,
  onName,
  onDestination,
  onCancel,
  onConfirm,
}: {
  dialog: RuntimeDialog | null;
  name: string;
  destination: string;
  error: string;
  busy: boolean;
  folders: string[];
  onName: (name: string) => void;
  onDestination: (path: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const kind = dialog?.kind;
  const tr = (key: string) => t(`services.live.${key}`);
  const title =
    kind === "remove"
      ? tr("confirmRemove")
      : kind === "rename"
        ? tr("rename")
        : kind === "file"
          ? tr("newFile")
          : kind === "folder"
            ? tr("newFolder")
            : t(`services.filesV2.${kind ?? "details"}`);
  return (
    <ConfirmDialog
      open={!!dialog}
      busy={busy}
      destructive={kind === "remove"}
      title={title}
      confirmLabel={
        kind === "remove"
          ? tr("remove")
          : kind === "details"
            ? t("common.close")
            : t("common.save")
      }
      onCancel={onCancel}
      onConfirm={onConfirm}
      description={
        <div className="space-y-4">
          {kind === "details" ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 break-all text-sm">
              {dialog?.entries[0] &&
                Object.entries({
                  [tr("name")]: dialog.entries[0].name,
                  [t("services.filesV2.path")]: dialog.entries[0].path,
                  [tr("size")]: `${dialog.entries[0].bytes.toLocaleString()} B`,
                  [t("services.filesV2.revision")]: dialog.entries[0].revision,
                  [t("services.filesV2.kind")]: dialog.entries[0].symlink
                    ? t("services.filesV2.symlink")
                    : t(
                        `servers.files.explorer.type_${dialog.entries[0].kind}`,
                      ),
                }).map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-text-secondary">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          ) : (
            <>
              {(kind === "move" ||
                kind === "copy" ||
                kind === "remove" ||
                kind === "archive") && (
                <ul className="max-h-32 overflow-auto break-all text-sm">
                  {dialog?.entries.map((entry) => (
                    <li key={entry.path}>{entry.path}</li>
                  ))}
                </ul>
              )}
              {kind === "remove" ? (
                <p>{tr("removeNote")}</p>
              ) : kind === "move" || kind === "copy" ? (
                <label className="block space-y-2">
                  <span>{t("services.filesV2.destination")}</span>
                  <input
                    aria-label={t("services.filesV2.destination")}
                    list="runtime-transfer-folders"
                    value={destination}
                    onChange={(event) => onDestination(event.target.value)}
                    className="w-full rounded-xl border border-border-subtle bg-background p-3"
                  />
                  <datalist id="runtime-transfer-folders">
                    {folders.map((path) => (
                      <option value={path} key={path} />
                    ))}
                  </datalist>
                </label>
              ) : (
                <label className="block space-y-2">
                  <span>{tr("name")}</span>
                  <input
                    aria-label={tr("name")}
                    value={name}
                    maxLength={255}
                    onChange={(event) => onName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        onConfirm();
                      }
                    }}
                    className="w-full rounded-xl border border-border-subtle bg-background p-3"
                  />
                </label>
              )}
              {["move", "copy", "archive", "extract"].includes(kind ?? "") && (
                <p className="text-xs text-text-secondary">
                  {t("services.filesV2.noOverwrite")}
                </p>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {error}
            </p>
          )}
        </div>
      }
    />
  );
}
