import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { settingsCategories } from "../config/settingsCategories";
import {
  canReadSettingsTab,
  settingsTabPath,
} from "../config/settingsNavigation";

export function SettingsCategoryList({
  permissions,
}: {
  permissions: readonly string[];
}) {
  const { t } = useTranslation();
  const categories = settingsCategories.filter(
    ({ id }) => id !== "overview" && canReadSettingsTab(id, permissions),
  );
  if (!categories.length) return null;

  return (
    <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface">
      {categories.map(({ id, labelKey, icon: Icon }) => (
        <li key={id}>
          <Link
            to={settingsTabPath(id)}
            className="group flex min-h-20 items-center gap-3 px-3 py-3 transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-4 lg:min-h-16"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/15 bg-primary/10 text-primary">
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold group-hover:text-primary">
                {t(labelKey)}
              </span>
              <span className="mt-1 block text-xs leading-5 text-text-secondary">
                {t(`adminSettings.workspace.categoryHelp.${id}`)}
              </span>
            </span>
            <ChevronRight
              size={16}
              aria-hidden="true"
              className="shrink-0 text-text-secondary group-hover:text-primary"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
