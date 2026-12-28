import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";

export const EggsNavigation = () => {
  const { t } = useTranslation();
  const canBrowse = useAuthStore(
    (state) => !!state.user?.permissions?.includes("egg-repository:sync"),
  );
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  return (
    <nav
      aria-label={t("eggs.navigation")}
      className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
    >
      {canBrowse && (
        <NavLink
          to="/admin/eggs/marketplace"
          className={({ isActive }) =>
            `rounded-xl px-4 py-2 text-sm ${isActive ? "bg-primary/15 text-primary" : "text-text-secondary"}`
          }
        >
          {t("eggs.marketplace.title")}
        </NavLink>
      )}
      {permissions.includes("egg:read") &&
        [
          ["/admin/eggs", "eggs.library"],
          ["/admin/eggs/repositories", "eggs.repositories"],
          ["/admin/eggs/tags", "eggs.tags"],
        ].map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `rounded-xl px-4 py-2 text-sm ${isActive ? "bg-primary/15 text-primary" : "text-text-secondary"}`
            }
          >
            {t(label)}
          </NavLink>
        ))}
      {permissions.includes("settings:read") && (
        <NavLink
          to="/admin/eggs/settings"
          className={({ isActive }) =>
            `rounded-xl px-4 py-2 text-sm ${isActive ? "bg-primary/15 text-primary" : "text-text-secondary"}`
          }
        >
          {t("adminSettings.workspace.eggSettings")}
        </NavLink>
      )}
    </nav>
  );
};
