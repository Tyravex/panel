import { useId, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SidebarItem } from "../config/navigation";
import {
  isSidebarItemActive,
  sidebarGroupTarget,
} from "../lib/isSidebarItemActive";

export function SidebarNavGroup({
  item,
  children,
  onNavigate,
}: {
  item: SidebarItem;
  children: ReactNode;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const controlsId = useId();
  const [choice, setChoice] = useState<{
    pathname: string;
    open: boolean;
  } | null>(null);
  const active = isSidebarItemActive(item, pathname);
  const target = sidebarGroupTarget(item);
  const open = choice?.pathname === pathname ? choice.open : active;
  const Icon = item.icon;
  const label = t(
    item.labelKey ??
      `navigation.${item.label.toLowerCase().replace(/\W+/g, "")}`,
    { defaultValue: item.label },
  );
  return (
    <div>
      <div
        className={`flex items-center rounded-xl text-sm font-medium transition-colors ${active ? "text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`}
      >
        <Link
          to={target ?? "#"}
          onClick={() => {
            setChoice({ pathname: target ?? pathname, open: true });
            onNavigate?.();
          }}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-4 pr-1 focus-visible:outline focus-visible:outline-primary"
        >
          <Icon size={17} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0">{label}</span>
        </Link>
        <button
          type="button"
          aria-label={t("sidebar.toggleGroup", { name: label })}
          aria-expanded={open}
          aria-controls={controlsId}
          onClick={() => setChoice({ pathname, open: !open })}
          className="shrink-0 rounded-lg p-3 hover:bg-white/5 focus-visible:outline focus-visible:outline-primary"
        >
          {open ? (
            <ChevronDown size={15} aria-hidden="true" />
          ) : (
            <ChevronRight size={15} aria-hidden="true" />
          )}
        </button>
      </div>
      {open && (
        <div
          id={controlsId}
          className="ml-6 mt-1 flex flex-col gap-1 border-l border-border-subtle pl-2"
        >
          {children}
        </div>
      )}
    </div>
  );
}
