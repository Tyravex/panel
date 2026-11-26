import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { SecurityCard, securityInput, securityButton } from "./SecurityCard";
export function EmailVerification({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation(),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const query = useQuery({
    queryKey: ["account-email", sessionKey],
    queryFn: ({ signal }) =>
      api
        .get<{ verified: boolean }>("/user/security/email", { signal })
        .then((result) => result.data),
    retry: false,
    gcTime: 0,
  });
  const send = async () => {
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
  };
  return (
    <SecurityCard title={t("profile.security.emailTitle")}>
      {query.isError ? (
        <p role="alert">{t("profile.security.error")}</p>
      ) : query.data?.verified ? (
        <p className="text-status-success">
          {t("profile.security.emailVerified")}
        </p>
      ) : (
        <>
          <p className="text-sm text-text-secondary">
            {t("profile.security.emailHelp")}
          </p>
          <label className="block space-y-2 text-sm">
            {t("profile.security.password")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={securityInput}
            />
          </label>
          <button
            className={securityButton}
            type="button"
            disabled={busy || !password || !query.data}
            onClick={() => void send()}
          >
            {t("profile.security.verifyEmail")}
          </button>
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
