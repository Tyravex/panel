import { useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { settingsStyles } from "../../components/settingsStyles";

export function BrandingDisclosure({
  title,
  icon: Icon,
  children,
  lazy = false,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  lazy?: boolean;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className={`group ${settingsStyles.card}`}
      onToggle={(event) => setOpened(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className={settingsStyles.icon}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={`min-w-0 flex-1 ${settingsStyles.title}`}>
          {title}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 text-text-secondary transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="mt-4 min-w-0">{(!lazy || opened) && children}</div>
    </details>
  );
}
