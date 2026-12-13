import { AlertTriangle, X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DialogFrame } from "./dialog/DialogFrame";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  destructive?: boolean;
};

export const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  busy = false,
  destructive = false,
}: ConfirmDialogProps) => {
  const { t } = useTranslation();

  const titleId = useId();
  const descriptionId = useId();

  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogFrame
      open={open}
      onClose={onCancel}
      busy={busy}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={cancelButtonRef}
      className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-2xl outline-none"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={
              destructive
                ? "rounded-xl bg-red-500/10 p-3 text-red-400"
                : "rounded-xl bg-amber-500/10 p-3 text-amber-400"
            }
          >
            <AlertTriangle size={22} aria-hidden="true" />
          </div>

          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label={t("common.close")}
          className="rounded-lg p-2 text-text-secondary transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div
        id={descriptionId}
        className="mb-7 text-sm leading-relaxed text-text-secondary"
      >
        {description}
      </div>

      <div className="flex justify-end gap-3">
        <button
          ref={cancelButtonRef}
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-xl border border-border-subtle px-5 py-2.5 font-medium transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
        >
          {t("common.cancel")}
        </button>

        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={
            destructive
              ? "rounded-xl bg-red-600 px-5 py-2.5 font-semibold text-white transition hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-40"
              : "rounded-xl bg-primary px-5 py-2.5 font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
          }
        >
          {busy ? t("common.saving") : confirmLabel}
        </button>
      </div>
    </DialogFrame>
  );
};
