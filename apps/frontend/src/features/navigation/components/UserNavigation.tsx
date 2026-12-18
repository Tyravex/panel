import { useTranslation } from "react-i18next";
import { NavigationItem } from "@/shared/ui/navigation/NavigationItem";
import { userNavigation } from "../config/user-navigation";

interface UserNavigationProps {
  onNavigate?: () => void;
  iconOnly?: boolean;
}

export function UserNavigation({
  onNavigate,
  iconOnly = false,
}: UserNavigationProps) {
  const { t } = useTranslation();
  return (
    <div className={`flex flex-col gap-1${iconOnly ? " items-center" : ""}`}>
      {userNavigation.map(({ id, icon, path, disabled, labelKey }) => (
        <NavigationItem
          key={id}
          label={t(labelKey ?? `sidebar.userNavigation.${id}`)}
          icon={icon}
          to={path}
          end
          disabled={disabled}
          iconOnly={iconOnly}
          disabledHint={t("sidebar.comingLater")}
          disabledBadge={t("sidebar.soon")}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}
