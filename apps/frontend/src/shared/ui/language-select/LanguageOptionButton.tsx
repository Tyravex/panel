import { Check, Lock } from "lucide-react";
import { LanguageFlag } from "./LanguageFlag";
import type { LanguageOption } from "./types";

export function LanguageOptionButton({
  option,
  selected,
  disabledLabel,
  busy,
  setup,
  onSelect,
}: {
  option: LanguageOption;
  selected: boolean;
  disabledLabel?: string;
  busy: boolean;
  setup: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={busy || !option.enabled}
      aria-label={
        !option.enabled && disabledLabel
          ? `${option.name} — ${disabledLabel}`
          : option.name
      }
      title={!option.enabled ? disabledLabel : undefined}
      onClick={onSelect}
      className={
        setup
          ? "setup-language-option"
          : `flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-9 lg:py-2 lg:text-[13px] ${selected ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`
      }
    >
      <LanguageFlag code={option.code} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="break-words">{option.name}</span>
        {!option.enabled && (
          <span className="text-xs font-normal text-text-secondary">
            {disabledLabel}
          </span>
        )}
      </span>
      {!option.enabled ? (
        <Lock size={15} aria-hidden="true" className="shrink-0" />
      ) : selected ? (
        <Check size={16} aria-hidden="true" className="shrink-0 text-primary" />
      ) : null}
    </button>
  );
}
