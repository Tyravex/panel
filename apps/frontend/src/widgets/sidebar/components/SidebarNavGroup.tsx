import { useId, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SidebarItem } from "../config/navigation";
import { navigationStyles } from '@/shared/ui/navigation/styles';
import { sidebarGroupId } from "../model/sidebarGroups.context";
import { useSidebarGroups } from "../hooks/useSidebarGroups";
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
  const { pathname, key } = useLocation();
  const controlsId = useId();
  const [choice, setChoice] = useState<{
    locationKey: string;
    open: boolean;
  } | null>(null);
  if (choice && choice.locationKey !== key) setChoice(null);
  const active = isSidebarItemActive(item, pathname);
  const groups = useSidebarGroups();
  const groupId = sidebarGroupId(item);
  const target = sidebarGroupTarget(item);
  const open = groups ? groups.openId === groupId : choice?.locationKey === key ? choice.open : active;
  const Icon = item.icon;
  const label = t(
    item.labelKey ??
      `navigation.${item.label.toLowerCase().replace(/\W+/g, "")}`,
    { defaultValue: item.label },
  );
  return (
    <div>
      <div
        className={`flex items-center rounded-xl text-sm font-medium transition-colors lg:text-[13px] ${active ? "text-text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`}
      >
        <Link
          to={target ?? "#"}
          onClick={() => {
            setChoice({ locationKey: key, open: true });
            groups?.select(groupId);
            onNavigate?.();
          }}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-3 pr-1 focus-visible:outline focus-visible:outline-primary lg:min-h-9 lg:gap-2.5 lg:py-2"
        >
          <Icon size={18} className={`${navigationStyles.icon} ${active ? "text-primary/70" : ""}`} aria-hidden="true" />
          <span className="min-w-0">{label}</span>
        </Link>
        <button
          type="button"
          aria-label={t("sidebar.toggleGroup", { name: label })}
          aria-expanded={open}
          aria-controls={controlsId}
          onClick={() => {
            setChoice({ locationKey: key, open: !open });
            groups?.select(open ? null : groupId);
          }}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/5 focus-visible:outline focus-visible:outline-primary lg:size-9"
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
          className="ml-4 mt-1 flex flex-col gap-1 border-l border-border-subtle/50 pl-1.5"
        >
          {children}
        </div>
      )}
    </div>
  );
}
