import { ArrowLeftRight } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { hasAdminAccess } from "@/features/navigation/lib/hasAdminAccess";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useAdministrativeAlertCount } from "@/features/notifications/hooks/useAdministrativeAlertCount";
import { AdministrativeAlertBadge } from "@/features/notifications/components/AdministrativeAlertBadge";
import { navigationStyles } from "@/shared/ui/navigation/styles";

type Props = { isAdmin: boolean; onNavigate?: () => void; collapsed?: boolean };

export function PanelSwitcher({
  isAdmin,
  onNavigate,
  collapsed = false,
}: Props) {
  const user = useAuthStore((state) => state.user);
  const { t } = useTranslation();
  const { allowed, counts, stale } = useAdministrativeAlertCount();

  if (!hasAdminAccess(user)) return null;

  const destination = isAdmin ? "/dashboard" : "/admin";

  const label = isAdmin ? t("sidebar.userPanel") : t("sidebar.adminPanel");
  const showBadge =
    !isAdmin && allowed && !!counts && counts.importantUnread > 0;
  const description =
    counts && counts.importantUnread
      ? t("Navbar.Notifications.context.adminBadgeLabel", {
          count: counts.importantUnread,
          critical: counts.criticalUnread,
          errors: counts.errorUnread,
        })
      : "";
  const link = (
    <NavLink
      to={destination}
      onClick={onNavigate}
      aria-label={!isAdmin && description ? `${label}. ${description}` : label}
      className={
        collapsed
          ? `${navigationStyles.railItem} relative overflow-visible border border-primary/20 bg-primary/10 text-primary hover:bg-primary/20`
          : `${navigationStyles.item} w-full border border-primary/20 bg-primary/10 font-medium text-primary hover:bg-primary/20${showBadge ? " pr-12" : ""}`
      }
    >
      <ArrowLeftRight
        size={18}
        className="shrink-0 lg:size-4"
        aria-hidden="true"
      />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    </NavLink>
  );
  const badge =
    showBadge && counts ? (
      <NavLink
        to="/admin/notifications?status=important&unread=1"
        onClick={onNavigate}
        aria-label={description}
        title={description}
        className={`absolute z-10 rounded-full focus-visible:outline focus-visible:outline-primary ${collapsed ? "-right-1 -top-1" : "right-3 top-1/2 -translate-y-1/2"}`}
      >
        <AdministrativeAlertBadge
          count={counts.importantUnread}
          critical={counts.criticalUnread > 0}
        />
      </NavLink>
    ) : null;
  const switcher = (
    <span className={`relative ${collapsed ? "inline-flex" : "flex w-full"}`}>
      {link}
      {badge}
    </span>
  );
  // Both panels keep the same outer box; a tooltip must not alter footer spacing.
  return (
    <div className={collapsed ? "inline-flex" : "w-full"}>
      {isAdmin || !allowed ? (
        switcher
      ) : (
        <InfoTip
          label={label}
          trigger={switcher}
          placement="top"
          className={
            collapsed ? "relative inline-flex" : "relative flex w-full"
          }
        >
          <strong className="block">
            {t("Navbar.Notifications.context.adminTitle")}
          </strong>
          {counts ? (
            <span className="mt-1 block whitespace-pre-line">
              {t("Navbar.Notifications.context.adminBadgeSummary", {
                count: counts.importantUnread,
                critical: counts.criticalUnread,
                errors: counts.errorUnread,
              })}
            </span>
          ) : null}
          {(stale || !counts) && (
            <span className="mt-1 block">
              {t(
                counts
                  ? "Navbar.Notifications.context.stale"
                  : "Navbar.Notifications.context.waiting",
              )}
            </span>
          )}
          <span className="mt-1 block">
            {t("Navbar.Notifications.context.openAdminHelp")}
          </span>
        </InfoTip>
      )}
    </div>
  );
}
