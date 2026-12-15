import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
export const updateButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border-subtle bg-background/50 px-3 py-2 text-sm font-medium transition hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40";
export const updateControl =
  "w-full min-w-0 rounded-xl border border-border-subtle bg-background/70 p-3 text-sm focus:border-primary focus:outline-none disabled:opacity-50";
export function UpdateSurface({
  title,
  icon: Icon,
  children,
  actions,
  className = "",
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-border-subtle bg-surface ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon size={19} className="shrink-0 text-primary" />
          {title}
        </h2>
        {actions}
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}
export function UpdateFact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-border-subtle/60 py-3 last:border-0">
      <dt className="text-text-secondary">{label}</dt>
      <dd className="max-w-full break-words text-right font-medium">
        {children}
      </dd>
    </div>
  );
}
