import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { accountSecurityApi } from "../api/account-security.api";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { SecurityCard } from "./SecurityCard";
import { formStyles } from "@/shared/ui/form/styles";
export function SessionList({ sessionKey }: { sessionKey: string }) {
  const { t, i18n } = useTranslation();
  const query = useQuery({
    queryKey: ["account-sessions", sessionKey],
    queryFn: ({ signal }) => accountSecurityApi.sessions(signal),
    retry: false,
    gcTime: 0,
  });
  const [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const revoke = async (id?: string) => {
    setBusy(true);
    setError(false);
    try {
      if (id) await accountSecurityApi.revoke(id, password);
      else await accountSecurityApi.revokeOthers(password);
      setPassword("");
      await query.refetch();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SecurityCard title={t("profile.security.sessions")}>
      <p className="text-sm text-text-secondary">
        {t("profile.security.sessionsHelp")}
      </p>
      <label className="block max-w-xl space-y-2 text-sm">
        {t("profile.security.password")}
        <input
          type="password"
          autoComplete="current-password"
          className={formStyles.input}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={busy}
        />
      </label>
      {query.isPending && <p>{t("common.loading")}</p>}
      {(query.isError || error) && (
        <p role="alert" className="text-status-danger">
          {t("profile.security.error")}
        </p>
      )}
      <ul className="space-y-3">
        {query.data?.items.map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle p-4"
          >
            <div className="min-w-0 space-y-1">
              <p className="break-all text-sm font-semibold">
                {session.userAgent || t("profile.security.unknownDevice")}
              </p>
              <p className="text-xs text-text-secondary">
                <PrivateValue value={session.ipAddress} /> ·{" "}
                {new Date(session.lastActivityAt).toLocaleString(i18n.language)}
              </p>
              {session.current && (
                <p className="text-xs text-status-success">
                  {t("profile.security.currentSession")}
                </p>
              )}
            </div>
            {!session.current && (
              <button
                type="button"
                className={formStyles.secondary}
                disabled={busy || !password}
                onClick={() => void revoke(session.id)}
              >
                {t("profile.security.revoke")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {query.data?.hasMore && (
        <p className="text-sm">{t("profile.security.moreSessions")}</p>
      )}
      <button
        type="button"
        className={formStyles.secondary}
        disabled={busy || !password}
        onClick={() => void revoke()}
      >
        {t("profile.security.revokeOthers")}
      </button>
    </SecurityCard>
  );
}
