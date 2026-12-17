import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { settingsStyles } from "./settingsStyles";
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
    <article className={`flex flex-col gap-4 ${settingsStyles.card}`}>
      <header className="flex items-start gap-3">
        <div className={settingsStyles.icon}>
          <Icon size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className={settingsStyles.title}>{title}</h2>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            {description}
          </p>
        </div>
      </header>
      {status && (
        <SettingsStatusBadge tone={tone}>{status}</SettingsStatusBadge>
      )}
      <div className="min-w-0 space-y-2.5 rounded-xl border border-border-subtle bg-background p-3 text-sm">
        {children}
      </div>
      {actions && (
        <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
          {actions}
        </footer>
      )}
    </article>
  );
}
