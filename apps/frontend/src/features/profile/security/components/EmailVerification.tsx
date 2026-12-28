import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useAccountEmail } from "../hooks/useAccountEmail";
import { SecurityCard } from "./SecurityCard";
import { formStyles } from "@/shared/ui/form/styles";
export function EmailVerification({
  sessionKey,
  embedded = false,
}: {
  sessionKey: string;
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const query = useAccountEmail(sessionKey);
  const [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const ready = query.data?.mailReady && query.data.publicUrlReady;
  return (
    <SecurityCard title={t("profile.security.emailTitle")} embedded={embedded}>
      {query.isPending ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("common.loading")}
        </p>
      ) : query.isError ? (
        <p role="alert">{t("profile.security.error")}</p>
      ) : (
        <>
          <span
            className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-medium ${query.data.verified ? "border-status-success/25 bg-status-success/10 text-status-success" : "border-status-warning/25 bg-status-warning/10 text-status-warning"}`}
          >
            {t(
              query.data.verified
                ? "profile.security.emailVerified"
                : "profile.account.emailUnverified",
            )}
          </span>
          {!query.data.mailReady && (
            <p className="rounded-xl border border-status-warning/25 bg-status-warning/5 p-3 text-sm text-status-warning">
              {t("profile.account.mailNotReady")}
            </p>
          )}
          {query.data.mailReady && !query.data.publicUrlReady && (
            <p className="text-sm text-status-warning">
              {t("profile.account.publicUrlNotReady")}
            </p>
          )}
          {!query.data.verified && ready && (
            <form
              className="space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                if (busy || !ready) return;
                const state = useAuthStore.getState();
                if (`${state.user?.id}:${state.sessionVersion}` !== sessionKey)
                  return;
                setBusy(true);
                try {
                  await api.post("/user/security/email", {
                    confirmationPassword: password,
                  });
                  setMessage("emailQueued");
                  setPassword("");
                } catch {
                  setMessage("emailUnavailable");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p className="text-sm text-text-secondary">
                {t("profile.security.emailHelp")}
              </p>
              <label className="block max-w-xl space-y-2 text-sm">
                <span>{t("profile.security.password")}</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={formStyles.input}
                />
              </label>
              <div className="flex justify-end">
                <button
                  className={formStyles.secondary}
                  disabled={busy || !password}
                >
                  {t("profile.security.verifyEmail")}
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {message && (
        <p role="status" className="text-sm">
          {t(`profile.security.${message}`)}
        </p>
      )}
    </SecurityCard>
  );
}
