import { ChevronDown, Languages } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { LanguageFlag } from "./LanguageFlag";
import { LanguageOptionButton } from "./LanguageOptionButton";
import type { LanguageSelectProps } from "./types";

/** Presentation only: callers own available languages, persistence and resource loading. */
export function LanguageSelect({
  options,
  value,
  label,
  disabledLabel,
  busy = false,
  disabled = false,
  onChange,
  onOpen,
  appearance = "default",
}: LanguageSelectProps) {
  const setup = appearance === "setup";
  const profile = appearance === "profile";
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const current =
    options.find((option) => option.code === value && option.enabled) ??
    options.find((option) => option.enabled);
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => {
      if (
        container.current &&
        !container.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open]);
  return (
    <div
      ref={container}
      className={setup ? "setup-language-picker" : "relative shrink-0"}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="true"
        aria-busy={busy}
        disabled={disabled}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((previous) => !previous);
        }}
        className={
          profile
            ? "flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-border-subtle bg-background/60 px-3 py-2.5 text-sm text-text-primary hover:bg-white/5 focus-visible:outline focus-visible:outline-primary disabled:opacity-60 lg:min-h-9 lg:py-2 lg:text-[13px]"
            : setup
              ? "setup-language-trigger"
              : `flex min-h-10 items-center gap-2.5 rounded-xl border border-border-subtle bg-surface/90 px-3 py-2 text-sm text-text-primary shadow-lg shadow-black/10 backdrop-blur-md transition-colors hover:border-primary/40 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${open ? "border-primary/50 bg-surface-elevated" : ""}`
        }
      >
        {!profile && (
          <Languages
            size={16}
            aria-hidden="true"
            className="shrink-0 text-primary"
          />
        )}
        <span className="flex min-w-0 items-center gap-2.5">
          <LanguageFlag code={current?.code} />
          <span className="truncate font-medium" title={current?.name}>
            {current?.name ?? label}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`ml-auto shrink-0 text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={id}
          className={
            profile
              ? "mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-border-subtle bg-surface p-1 shadow-lg"
              : setup
                ? "setup-language-options"
                : "absolute right-0 top-full z-50 mt-2 max-h-64 w-56 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-border-subtle bg-surface p-1.5 shadow-2xl shadow-black/30"
          }
        >
          {options.map((option) => {
            const selected = option.enabled && option.code === value;
            return (
              <LanguageOptionButton
                key={option.code}
                option={option}
                selected={selected}
                disabledLabel={disabledLabel}
                busy={busy}
                setup={setup}
                onSelect={() => {
                  if (busy || !option.enabled) return;
                  onChange(option.code);
                  setOpen(false);
                  trigger.current?.focus();
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
