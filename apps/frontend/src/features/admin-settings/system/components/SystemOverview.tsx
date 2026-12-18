import { ConfigurationSummary } from "./ConfigurationSummary";
export function SystemOverview({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  return (
    <section className="grid items-start gap-4 xl:grid-cols-2">
      {permissions.includes("mail:read") && (
        <ConfigurationSummary
          section="mail"
          operationsLink
          sessionKey={sessionKey}
          permissions={permissions}
        />
      )}
      {permissions.includes("system:read") && (
        <ConfigurationSummary
          section="resources"
          sessionKey={sessionKey}
          permissions={permissions}
        />
      )}
    </section>
  );
}
