import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_CATEGORIES,
  type ResolvedNotificationPreferences,
} from "@shared/types";
import { NotificationCategoryOverrides } from "./NotificationCategoryOverrides";
import { useAuthStore } from "@/shared/session/model/auth.store";
export function NotificationCategorySettings({
  draft,
  disabled,
  onChange,
  administrative = false,
}: {
  draft: ResolvedNotificationPreferences;
  disabled: boolean;
  onChange: (value: ResolvedNotificationPreferences) => void;
  administrative?: boolean;
}) {
  const { t } = useTranslation();
  const permissions = useAuthStore((state) => state.user?.permissions ?? []);
  const categoryPermissions: Record<string, string> = {
    INFRASTRUCTURE: "node:read",
    BACKUP: "backup:read",
    SERVICE: "service:read:any",
    ACCOUNT: "system:read",
    SECURITY: "system:read",
    UPDATE: "system:read",
    GENERAL: "system:read",
  };
  const tr = (key: string) => t(`userSettings.notificationPreferences.${key}`);
  const form = { update: onChange };
  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle">
      <table className="w-full text-left text-sm">
        <thead className="bg-background/50 text-xs text-text-secondary">
          <tr>
            <th className="px-3 py-2 font-medium">{tr("category")}</th>
            <th className="w-28 px-3 py-2 text-center font-medium">
              {tr("delivery")}
            </th>
            <th className="px-3 py-2 font-medium">
              {tr("management.categoryOptions")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {NOTIFICATION_CATEGORIES.filter((category) =>
            administrative
              ? permissions.includes(
                  categoryPermissions[category] ?? "system:read",
                )
              : category !== "INFRASTRUCTURE",
          ).map((category) => (
            <tr key={category}>
              <th scope="row" className="px-3 py-2 font-normal">
                <span className="block font-medium">
                  {tr(`categories.${category}`)}
                </span>
                {category === "SECURITY" && (
                  <span className="block text-xs text-text-secondary">
                    {tr("securityHelp")}
                  </span>
                )}
              </th>
              <td className="px-3 py-2 text-center">
                <input
                  type="checkbox"
                  aria-label={`${tr("delivery")} — ${tr(`categories.${category}`)}`}
                  checked={draft.categories[category]}
                  disabled={disabled}
                  onChange={(event) =>
                    form.update({
                      ...draft,
                      categories: {
                        ...draft.categories,
                        [category]: event.target.checked,
                      },
                    })
                  }
                  className="accent-primary"
                />
              </td>
              <td className="px-3 py-2">
                <NotificationCategoryOverrides
                  category={category}
                  value={draft}
                  disabled={disabled}
                  onChange={onChange}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
