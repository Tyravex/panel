import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
import { AuthCard } from "./AuthCard";
import { AuthHeader } from "./AuthHeader";
import { AuthSubmitButton } from "./AuthSubmitButton";

export function ConfirmEmailChange() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState(false);
  return (
    <AuthCard>
      <AuthHeader
        title={t("profile.account.confirmEmailTitle")}
        description={t("profile.account.emailChangeHelp")}
      />
      {done ? (
        <p role="status" className="text-status-success">
          {t("profile.account.emailChangeDone")}
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            setError(false);
            try {
              await api.post("/auth/email-change/complete", {
                id: params.get("id"),
                token: params.get("token"),
              });
              useAuthStore.getState().logout();
              useUser.getState().setUser(null);
              client.clear();
              localStorage.removeItem("token");
              localStorage.removeItem("access_token");
              setDone(true);
              window.history.replaceState(null, "", "/confirm-email-change");
            } catch {
              setError(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && (
            <p role="alert" className="text-status-danger">
              {t("profile.account.errors.emailLink")}
            </p>
          )}
          <AuthSubmitButton
            isSubmitting={busy}
            label={t("profile.account.confirmEmail")}
            submittingLabel={t("common.loading")}
          />
        </form>
      )}
      <Link to="/login" className="mt-5 inline-block text-sm text-primary">
        {t("auth.security.backLogin")}
      </Link>
    </AuthCard>
  );
}
