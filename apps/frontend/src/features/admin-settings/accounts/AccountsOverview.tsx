import { ConfigurationSummary } from "../system/components/ConfigurationSummary";
import { securityViews } from "../system/config/configurationViews";
import { RegistrationSettingsCard } from "../components/RegistrationSettingsCard";
import { DefaultRoleOverview } from "../users/default-role/components/DefaultRoleOverview";
export function AccountsOverview({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  return (
    <div className="space-y-4">
      {permissions.includes("settings:read") && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <RegistrationSettingsCard />
          <DefaultRoleOverview />
        </div>
      )}
      {permissions.includes("security:read") && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {securityViews.map((view) => (
            <ConfigurationSummary
              key={view}
              section="security"
              view={view}
              permissions={permissions}
              sessionKey={sessionKey}
            />
          ))}
        </div>
      )}
    </div>
  );
}
