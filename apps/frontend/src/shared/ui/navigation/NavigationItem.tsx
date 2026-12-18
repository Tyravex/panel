import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { navigationStyles } from "./styles";

type Props = {
  label: string;
  icon: LucideIcon;
  to?: string;
  end?: boolean;
  nested?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  disabledBadge?: string;
  badge?: ReactNode;
  excludeActivePaths?: readonly string[];
  onNavigate?: () => void;
};

/** Navigation configuration and permission checks belong to callers, not the shared row. */
export function NavigationItem({
  label,
  icon: Icon,
  to,
  end,
  nested = false,
  iconOnly = false,
  disabled = false,
  disabledHint,
  disabledBadge,
  badge,
  excludeActivePaths,
  onNavigate,
}: Props) {
  const { pathname } = useLocation();
  const excluded = excludeActivePaths?.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  const unavailable = disabled || !to;
  const base = iconOnly
    ? navigationStyles.railItem
    : nested
      ? navigationStyles.nestedItem
      : navigationStyles.item;
  const content = (
    <>
      <Icon
        size={18}
        className={iconOnly ? "shrink-0" : navigationStyles.icon}
        aria-hidden="true"
      />
      {!iconOnly && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!iconOnly && unavailable && disabledBadge && (
        <span className="shrink-0 text-[10px]">{disabledBadge}</span>
      )}
      {!iconOnly && !unavailable && badge}
    </>
  );

  if (disabled || !to) {
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label={iconOnly ? label : undefined}
        title={
          iconOnly
            ? `${label}${disabledHint ? ` — ${disabledHint}` : ""}`
            : disabledHint
        }
        className={`${base} cursor-not-allowed font-medium text-text-secondary opacity-50`}
      >
        {content}
      </span>
    );
  }

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      aria-current={excluded ? false : undefined}
      className={({ isActive }) =>
        `${base} ${isActive && !excluded ? navigationStyles.active : navigationStyles.inactive}`
      }
    >
      {content}
    </NavLink>
  );
}
