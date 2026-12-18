import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DialogFrame } from "./DialogFrame";

export function Modal({
  open,
  title,
  description,
  busy = false,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      busy={busy}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      className="flex max-h-[90svh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-background shadow-2xl"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle p-5">
        <div>
          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
          {description && (
            <div
              id={descriptionId}
              className="mt-2 text-sm text-text-secondary"
            >
              {description}
            </div>
          )}
        </div>
        <button
          type="button"
          disabled={busy}
          aria-label={t("common.close")}
          onClick={onClose}
          className="rounded-lg p-2 hover:bg-white/5 disabled:opacity-40"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      {footer && (
        <footer className="shrink-0 border-t border-border-subtle bg-surface p-4 sm:p-5">
          {footer}
        </footer>
      )}
    </DialogFrame>
  );
}
