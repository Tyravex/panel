import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
export function SessionIdleWarning({
  remaining,
  busy,
  failed,
  onStay,
}: {
  remaining: number;
  busy: boolean;
  failed: boolean;
  onStay: () => void;
}) {
  const { t } = useTranslation();
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    button.current?.focus();
    const focus = (event: FocusEvent) => {
      if (!dialog.current?.contains(event.target as Node))
        button.current?.focus();
    };
    document.addEventListener("focusin", focus);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("focusin", focus);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4">
      <section
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-warning-title"
        aria-describedby="idle-warning-description"
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault();
            button.current?.focus();
          }
        }}
        className="w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-2xl"
      >
        <h2 id="idle-warning-title" className="text-xl font-semibold">
          {t("profile.idle.warningTitle")}
        </h2>
        <p
          id="idle-warning-description"
          className="text-sm text-text-secondary"
        >
          {t("profile.idle.warning", { count: remaining })}
        </p>
        {failed && (
          <p role="alert" className="text-sm text-status-danger">
            {t("profile.idle.failed")}
          </p>
        )}
        <button
          ref={button}
          disabled={busy}
          onClick={onStay}
          className="rounded-xl bg-primary px-5 py-3 font-semibold text-background disabled:opacity-50"
        >
          {t("profile.idle.stay")}
        </button>
      </section>
    </div>
  );
}
