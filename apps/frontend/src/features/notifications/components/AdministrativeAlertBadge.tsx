export function AdministrativeAlertBadge({
  count,
  critical,
  collapsed = false,
}: {
  count: number;
  critical: boolean;
  collapsed?: boolean;
}) {
  if (count < 1) return null;
  return (
    <span
      aria-hidden="true"
      data-administrative-alert-badge
      className={`flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${critical ? "bg-status-danger/20 text-status-danger" : "bg-status-warning/20 text-status-warning"} ${collapsed ? "absolute -right-1 -top-1 ring-2 ring-surface" : "ml-auto"}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
