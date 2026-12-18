import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { settingsStyles } from "../../components/settingsStyles";

export function BrandingSection({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section className={`space-y-4 ${settingsStyles.card}`}>
      <header className="flex items-start gap-3">
        <span className={settingsStyles.icon}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className={settingsStyles.title}>{title}</h2>
          {description && (
            <p className="mt-1 text-xs leading-5 text-text-secondary">
              {description}
            </p>
          )}
        </div>
      </header>
      {children}
    </section>
  );
}
