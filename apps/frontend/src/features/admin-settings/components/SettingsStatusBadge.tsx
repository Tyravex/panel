import type { ReactNode } from "react";

export type SettingsStatusTone =
  | "positive"
  | "negative"
  | "neutral"
  | "warning";
const colors: Record<SettingsStatusTone, string> = {
  positive: "border-status-success/30 bg-status-success/10 text-status-success",
  negative: "border-status-danger/30 bg-status-danger/10 text-status-danger",
  warning: "border-status-warning/30 bg-status-warning/10 text-status-warning",
  neutral: "border-border-subtle bg-background text-text-secondary",
};

export function SettingsStatusBadge({
  tone,
  children,
}: {
  tone: SettingsStatusTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 self-start rounded-lg border px-3 py-1 text-xs font-semibold ${colors[tone]}`}
    >
      {children}
    </span>
  );
}
