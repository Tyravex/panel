import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ConfigurationAttention } from "./ConfigurationAttention";
import { SettingsCategoryList } from "./SettingsCategoryList";
export function SettingsOverview({
  permissions,
}: {
  permissions: readonly string[];
}) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const checks = [
    { section: "security", permission: "security:read" },
    { section: "mail", permission: "mail:read" },
    { section: "backups", permission: "backup:read" },
    { section: "alerts", permission: "system:read" },
  ] as const;
  return (
    <div className="space-y-5">
      <section
        aria-label={t("adminSettings.workspace.configurationState")}
        className="grid gap-3 md:grid-cols-2"
      >
        {checks
          .filter((check) => permissions.includes(check.permission))
          .map((check) => (
            <ConfigurationAttention
              key={check.section}
              section={check.section}
              sessionKey={`${user?.id}:${session}`}
            />
          ))}
      </section>
      <SettingsCategoryList permissions={permissions} />
    </div>
  );
}
