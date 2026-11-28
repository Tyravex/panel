import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  SettingsStatusBadge,
  type SettingsStatusTone,
} from "./SettingsStatusBadge";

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
  tone?: SettingsStatusTone;
  actions?: ReactNode;
  children: ReactNode;
}) {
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
        <SettingsStatusBadge tone={tone}>{status}</SettingsStatusBadge>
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
