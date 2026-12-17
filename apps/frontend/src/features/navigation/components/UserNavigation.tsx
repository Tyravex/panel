import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";
import { userNavigation } from "../config/user-navigation";
import { navigationStyles } from "@/shared/ui/navigation/styles";

interface UserNavigationProps {
  onNavigate?: () => void;
}

export function UserNavigation({ onNavigate }: UserNavigationProps) {
  const { t } = useTranslation();
  const base = navigationStyles.item;
  return (
    <div className="flex flex-col gap-1">
      {userNavigation.map(({ id, icon: Icon, path, disabled, labelKey }) => {
        const label = t(labelKey ?? `sidebar.userNavigation.${id}`);
        if (disabled || !path) {
          return (
            <div
              key={id}
              aria-disabled="true"
              title={t("sidebar.comingLater")}
              className={`${base} cursor-not-allowed text-text-secondary opacity-50`}
            >
              <Icon
                size={18}
                className={navigationStyles.icon}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="shrink-0 text-[10px]">{t("sidebar.soon")}</span>
            </div>
          );
        }
        return (
          <NavLink
            key={id}
            to={path}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              `${base} ${
                isActive
                  ? "bg-primary/15 font-semibold text-primary"
                  : "text-text-secondary hover:bg-white/5 hover:text-text-primary"
              }`
            }
          >
            <Icon
              size={18}
              className={navigationStyles.icon}
              aria-hidden="true"
            />
            <span className="truncate">{label}</span>
          </NavLink>
        );
      })}
    </div>
  );
}
