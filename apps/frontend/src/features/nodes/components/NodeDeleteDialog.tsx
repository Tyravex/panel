import type { NodeRecord } from "@shared/types";
import { Trash2 } from "lucide-react";
import type { KeyboardEvent, RefObject } from "react";
import { useTranslation } from "react-i18next";
export function NodeDeleteDialog({
  deleteTarget,
  deleteDialogRef,
  deleteInputRef,
  handleDeleteDialogKeyDown,
  deleteConfirmation,
  setDeleteConfirmation,
  deleteError,
  busyId,
  closeDeleteDialog,
  confirmDelete,
}: {
  deleteTarget: NodeRecord | null;
  deleteDialogRef: RefObject<HTMLDivElement | null>;
  deleteInputRef: RefObject<HTMLInputElement | null>;
  handleDeleteDialogKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  deleteConfirmation: string;
  setDeleteConfirmation: (value: string) => void;
  deleteError: string;
  busyId: string | null;
  closeDeleteDialog: () => void;
  confirmDelete: () => Promise<void>;
}) {
  const { t } = useTranslation();
  if (!deleteTarget) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="presentation"
    >
      <div
        ref={deleteDialogRef}
        role="dialog"
        tabIndex={-1}
        onKeyDown={handleDeleteDialogKeyDown}
        aria-modal="true"
        aria-labelledby="delete-node-title"
        aria-describedby="delete-node-description"
        className="w-full max-w-lg rounded-2xl border border-red-500/30 bg-surface p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center gap-3 text-red-400">
          <Trash2 size={24} aria-hidden="true" />
          <h2 id="delete-node-title" className="text-xl font-bold">
            {t("adminNodes.deleteTitle")}
          </h2>
        </div>

        <p
          id="delete-node-description"
          className="mb-4 text-sm text-text-secondary"
        >
          {t("adminNodes.deleteWarning")}
        </p>

        <div className="mb-4 rounded-lg border border-border-subtle bg-background/50 p-3">
          <span className="block text-xs text-text-secondary">
            {t("adminNodes.name")}
          </span>
          <strong className="break-all text-sm">{deleteTarget.name}</strong>
        </div>

        <label
          htmlFor="delete-node-confirmation"
          className="mb-2 block text-sm font-medium"
        >
          {t("adminNodes.deleteTypeName")}
        </label>

        <input
          ref={deleteInputRef}
          id="delete-node-confirmation"
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={deleteConfirmation}
          onChange={(event) => setDeleteConfirmation(event.target.value)}
          disabled={busyId !== null}
          placeholder={deleteTarget.name}
          className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2 text-sm outline-none focus:border-red-400 disabled:opacity-50"
        />

        {deleteError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
          >
            {deleteError}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={closeDeleteDialog}
            disabled={busyId !== null}
            className="rounded-lg border border-border-subtle px-4 py-2 text-sm font-medium hover:bg-white/5 disabled:opacity-50"
          >
            {t("adminNodes.cancelDelete")}
          </button>

          <button
            type="button"
            onClick={() => void confirmDelete()}
            disabled={
              busyId !== null || deleteConfirmation !== deleteTarget.name
            }
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 size={16} aria-hidden="true" />
            {busyId === deleteTarget.id
              ? t("adminNodes.deleting")
              : t("adminNodes.deleteTitle")}
          </button>
        </div>
      </div>
    </div>
  );
}
