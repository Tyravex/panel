import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { accountSecurityApi } from "../api/account-security.api";
export function MfaEnrollmentNotice() {
  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion),
    { t, i18n } = useTranslation();
  const query = useQuery({
    queryKey: ["account-mfa", `${user?.id}:${version}`],
    queryFn: ({ signal }) => accountSecurityApi.mfa(signal),
    enabled: !!user?.permissions.length,
    retry: false,
    gcTime: 0,
    staleTime: 30000,
    refetchInterval: 60000,
  });
  if (!query.data?.required || query.data.enabled) return null;
  return (
    <aside
      role="status"
      className="mb-5 space-y-2 rounded-xl border border-status-warning/40 bg-status-warning/10 p-4 text-sm"
    >
      <p>
        {t("profile.security.requiredNotice")}
        {query.data.graceEndsAt && (
          <> {new Date(query.data.graceEndsAt).toLocaleString(i18n.language)}</>
        )}
      </p>
      <Link
        to="/profile?tab=security"
        className="font-semibold text-primary underline"
      >
        {t("profile.security.setup")}
      </Link>
    </aside>
  );
}
