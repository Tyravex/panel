import { useTranslation } from "react-i18next";
import type { ServiceMemberSummary } from "@shared/types";
export function ServiceMembersReadOnly({
  members,
}: {
  members: ServiceMemberSummary[];
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      {!members.length && (
        <p className="text-text-secondary">{t("serviceMembers.empty")}</p>
      )}
      {members.map((member) => (
        <article
          key={member.userId}
          className="rounded-xl border border-border-subtle p-4"
        >
          <strong>{member.user?.username ?? member.userId}</strong>
          <details className="mt-2 text-xs text-text-secondary">
            <summary className="cursor-pointer text-primary">
              {t("serviceMembers.viewPermissions")}
            </summary>
            <ul className="mt-2 space-y-1">
              {member.permissions.map((permission) => (
                <li key={permission}>
                  {t(
                    `serviceMembers.permissions.${permission.replace(/:/g, "_")}`,
                  )}
                </li>
              ))}
            </ul>
          </details>
        </article>
      ))}
    </div>
  );
}
