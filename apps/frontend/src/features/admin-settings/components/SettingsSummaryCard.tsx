import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function SettingsSummaryCard({
  title,
  description,
  icon: Icon,
  status,
  tone = "neutral",
  actions,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  status?: string;
  tone?: "positive" | "neutral" | "warning";
  actions?: ReactNode;
  children: ReactNode;
}) {
  const color =
    tone === "positive"
      ? "border-status-success/30 bg-status-success/10 text-status-success"
      : tone === "warning"
        ? "border-status-warning/30 bg-status-warning/10 text-status-warning"
        : "border-border-subtle bg-background text-text-secondary";
  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6">
      <header className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <Icon size={24} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            {description}
          </p>
        </div>
      </header>
      {status && (
        <p
          className={`self-start rounded-lg border px-3 py-1 text-xs font-semibold ${color}`}
        >
          {status}
        </p>
      )}
      <div className="min-w-0 space-y-3 rounded-xl border border-border-subtle bg-background p-4 text-sm">
        {children}
      </div>
      {actions && (
        <footer className="mt-auto flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
          {actions}
        </footer>
      )}
    </article>
  );
}
