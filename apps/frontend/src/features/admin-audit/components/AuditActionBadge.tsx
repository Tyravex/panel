import { useTranslation } from "react-i18next";
import { auditTone, canonicalAuditAction } from "@shared/types";
const tones = {
  create: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  update: "border-sky-500/30 bg-sky-500/10 text-sky-400",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  delete: "border-rose-500/30 bg-rose-500/10 text-rose-400",
  settings: "border-violet-500/30 bg-violet-500/10 text-violet-400",
};
export function AuditActionBadge({ action }: { action: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-medium ${tones[auditTone(action)]}`}
    >
      {t(`adminAudit.actions.${canonicalAuditAction(action)}`, {
        defaultValue: action,
      })}
    </span>
  );
}
