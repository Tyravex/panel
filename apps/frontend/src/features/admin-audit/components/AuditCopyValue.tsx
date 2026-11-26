import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useTranslation } from "react-i18next";

export function AuditCopyValue({ value }: { value: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  return (
    <div className="flex min-w-0 items-center gap-1 text-xs text-text-secondary">
      <span className="truncate font-mono" title={value}>
        {value}
      </span>
      <button
        type="button"
        className="shrink-0 rounded p-1 hover:bg-white/10"
        aria-label={t("adminAudit.copyId", { id: value })}
        onClick={() => {
          if (!navigator.clipboard) {
            setState("error");
            return;
          }
          navigator.clipboard
            .writeText(value)
            .then(() => setState("copied"))
            .catch(() => setState("error"));
        }}
      >
        {state === "copied" ? <Check size={13} /> : <Copy size={13} />}
      </button>
      <span
        role="status"
        className={state === "error" ? "text-rose-400" : "sr-only"}
      >
        {state === "error"
          ? t("adminAudit.copyError")
          : state === "copied"
            ? t("adminAudit.copied")
            : ""}
      </span>
    </div>
  );
}
