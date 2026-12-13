import { Check, ChevronDown, Languages, Lock } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type Option = { code: string; name: string; enabled: boolean };
type Props = {
  options: readonly Option[];
  value: string;
  label: string;
  disabledLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  onChange: (code: string) => void;
  onOpen?: () => void;
  appearance?: "default" | "setup" | "profile";
};
const countries: Record<string, string> = { en: "gb", pl: "pl", de: "de" };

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
}: Props) {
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
            ? "flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-background/60 px-3 py-2.5 text-sm text-text-primary hover:bg-white/5 disabled:opacity-60"
            : setup
              ? "setup-language-trigger"
              : `flex min-h-10 items-center gap-2.5 rounded-xl border border-border-subtle bg-surface/90 px-3 py-2 text-sm text-text-primary shadow-lg shadow-black/10 backdrop-blur-md transition-colors hover:border-primary/40 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${open ? "border-primary/50 bg-surface-elevated" : ""}`
        }
      >
        <Languages size={16} aria-hidden="true" className="text-primary" />
        {current && countries[current.code] && (
          <span
            className={`fi fi-${countries[current.code]} rounded-sm shadow-sm`}
            aria-hidden="true"
          />
        )}
        <span className="font-medium">{current?.name ?? label}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={id}
          className={
            profile
              ? "mt-2 overflow-hidden rounded-xl border border-border-subtle bg-surface p-1.5 shadow-lg"
              : setup
                ? "setup-language-options"
                : "absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-2xl shadow-black/30"
          }
        >
          {options.map((option) => {
            const selected = option.enabled && option.code === value;
            return (
              <button
                key={option.code}
                type="button"
                aria-pressed={selected}
                disabled={busy || !option.enabled}
                aria-label={
                  !option.enabled && disabledLabel
                    ? `${option.name} — ${disabledLabel}`
                    : option.name
                }
                title={!option.enabled ? disabledLabel : undefined}
                onClick={() => {
                  if (busy || !option.enabled) return;
                  onChange(option.code);
                  setOpen(false);
                  trigger.current?.focus();
                }}
                className={
                  setup
                    ? "setup-language-option"
                    : `flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-45 ${selected ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`
                }
              >
                {countries[option.code] && (
                  <span
                    className={`fi fi-${countries[option.code]} rounded-sm shadow-sm`}
                    aria-hidden="true"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span>{option.name}</span>
                  {!option.enabled && (
                    <span className="text-xs font-normal text-text-secondary">
                      {disabledLabel}
                    </span>
                  )}
                </span>
                {!option.enabled ? (
                  <Lock size={15} aria-hidden="true" />
                ) : selected ? (
                  <Check
                    size={16}
                    aria-hidden="true"
                    className="text-primary"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
