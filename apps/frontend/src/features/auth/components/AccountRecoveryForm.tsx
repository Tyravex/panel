import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { AuthCard } from "./AuthCard";
import { AuthHeader } from "./AuthHeader";
import { AuthInput } from "./AuthInput";
import { AuthSubmitButton } from "./AuthSubmitButton";

export function AccountRecoveryForm({
  mode,
}: {
  mode: "request" | "reset" | "verify";
}) {
  const { t } = useTranslation(),
    [params] = useSearchParams();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState("");
  const [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      if (mode === "request") await api.post("/auth/password-reset", { email });
      else
        await api.post(
          mode === "reset"
            ? "/auth/password-reset/complete"
            : "/auth/email-verification",
          {
            userId: Number(params.get("user")),
            token: params.get("token"),
            ...(mode === "reset" ? { newPassword: password, code } : {}),
          },
        );
      setPassword("");
      setCode("");
      setDone(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthCard>
      <AuthHeader
        title={t(`auth.security.${mode}Title`)}
        description={t(`auth.security.${mode}Help`)}
      />
      {done ? (
        <p role="status" className="text-sm text-status-success">
          {t(`auth.security.${mode}Done`)}
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-5">
          {mode === "request" && (
            <AuthInput
              id="recovery-email"
              label={t("auth.security.email")}
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
          {mode === "reset" && (
            <>
              <AuthInput
                id="recovery-password"
                label={t("auth.security.newPassword")}
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={72}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <AuthInput
                id="recovery-code"
                label={t("auth.security.codeIfEnabled")}
                type="text"
                autoComplete="one-time-code"
                maxLength={128}
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {t("auth.security.recoveryError")}
            </p>
          )}
          <AuthSubmitButton
            isSubmitting={busy}
            label={t("auth.security.continue")}
            submittingLabel={t("common.loading")}
          />
        </form>
      )}
      <Link className="mt-6 inline-block text-sm text-primary" to="/login">
        {t("auth.security.backLogin")}
      </Link>
    </AuthCard>
  );
}
