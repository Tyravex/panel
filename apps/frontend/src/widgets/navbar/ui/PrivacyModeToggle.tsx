import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "@/shared/ui/toast";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { usePrivacyShortcut } from "@/shared/privacy/lib/usePrivacyShortcut";

export function PrivacyModeToggle() {
  const { t } = useTranslation(),
    id = useId();
  const enabled = usePrivacyMode((state) => state.enabled),
    hideEmails = usePrivacyMode((state) => state.hideEmails);
  const [open, setOpen] = useState(false),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const toggle = useCallback(() => {
    const next = usePrivacyMode.getState().toggle();
    toast.info(t(next ? "Navbar.Privacy.enabled" : "Navbar.Privacy.disabled"), {
      id: "privacy-mode",
    });
  }, [t]);
  usePrivacyShortcut(toggle);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    root.current
      ?.querySelector<HTMLInputElement>('input[type="checkbox"]')
      ?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const Icon = enabled ? EyeOff : Eye;
  return (
    <div
      ref={root}
      className="relative flex items-center rounded-xl"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <button
        type="button"
        aria-pressed={enabled}
        aria-label={t("Navbar.Privacy.toggle")}
        aria-keyshortcuts="Control+Shift+H Meta+Shift+H"
        title={`${t("Navbar.Privacy.description")} ${t("Navbar.Privacy.emailOptional")} (Ctrl+Shift+H)`}
        onClick={toggle}
        className={`flex size-10 items-center justify-center rounded-xl transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${enabled ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-primary/10 hover:text-text-primary"}`}
      >
        <Icon size={21} aria-hidden="true" />
      </button>
      <button
        ref={trigger}
        type="button"
        aria-label={t("Navbar.Privacy.options")}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
        className="flex h-9 w-5 items-center justify-center rounded-lg text-text-secondary hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <section
          id={id}
          role="dialog"
          aria-label={t("Navbar.Privacy.options")}
          className="absolute right-0 top-full z-50 mt-3 w-[min(21rem,calc(100vw-2rem))] space-y-4 rounded-2xl border border-border-subtle bg-surface-elevated p-4 shadow-xl"
        >
          <h2 className="font-semibold">{t("Navbar.Privacy.title")}</h2>
          <p className="text-sm text-text-secondary">
            {t("Navbar.Privacy.description")}
          </p>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={enabled}
              onChange={toggle}
              className="size-4 accent-primary"
            />
            {t("Navbar.Privacy.enable")}
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={hideEmails}
              onChange={(event) =>
                usePrivacyMode.getState().setHideEmails(event.target.checked)
              }
              className="size-4 accent-primary"
            />
            {t("Navbar.Privacy.hideEmails")}
          </label>
          <p className="text-xs leading-5 text-text-secondary">
            {t("Navbar.Privacy.help")}
          </p>
        </section>
      )}
    </div>
  );
}
