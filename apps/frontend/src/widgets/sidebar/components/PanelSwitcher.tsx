import { ArrowLeftRight } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { hasAdminAccess } from "@/features/navigation/lib/hasAdminAccess";
import { useAuthStore } from "@/app/store/auth.store";

type Props = { isAdmin: boolean; onNavigate?: () => void };

export function PanelSwitcher({ isAdmin, onNavigate }: Props) {
  const user = useAuthStore((state) => state.user);
  const { t } = useTranslation();

  if (!hasAdminAccess(user)) return null;

  const destination = isAdmin ? "/dashboard" : "/admin";

  return (
    <NavLink
      to={destination}
      onClick={onNavigate}
      aria-label={isAdmin ? t("sidebar.userPanel") : t("sidebar.adminPanel")}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/20 lg:min-h-9 lg:gap-2 lg:py-2 lg:text-[13px]"
    >
      <ArrowLeftRight size={18} className="shrink-0 lg:size-4" aria-hidden="true" />
      <span>{isAdmin ? t("sidebar.userPanel") : t("sidebar.adminPanel")}</span>
    </NavLink>
  );
}
