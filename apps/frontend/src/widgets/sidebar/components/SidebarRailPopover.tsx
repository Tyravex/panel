import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";

export const sidebarRailButton =
  "flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

export function SidebarRailPopover({
  label,
  icon: Icon,
  active = false,
  children,
  onNavigate,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  children: ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <Popover className="relative">
      <PopoverButton
        aria-label={label}
        title={label}
        className={`${sidebarRailButton} ${active ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"} data-open:bg-primary/15 data-open:text-primary`}
      >
        <Icon size={18} aria-hidden="true" />
      </PopoverButton>
      <PopoverPanel
        anchor="right start"
        portal
        focus
        className="sidebar-scroll z-[70] max-h-[calc(100dvh-24px)] w-72 max-w-[calc(100vw-88px)] overflow-y-auto rounded-xl border border-border-subtle bg-surface p-3 text-text-primary shadow-xl [--anchor-gap:24px] [--anchor-padding:12px] focus:outline-none"
      >
        {({ close }) => (
          <div
            onClick={(event) => {
              // Submenu toggles stay open; only actual navigation dismisses the flyout.
              if ((event.target as Element).closest("a[href]")) {
                close();
                onNavigate?.();
              }
            }}
          >
            <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
              {label}
            </p>
            <div className="space-y-1">{children}</div>
          </div>
        )}
      </PopoverPanel>
    </Popover>
  );
}
