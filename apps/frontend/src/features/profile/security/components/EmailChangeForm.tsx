import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { formStyles } from "@/shared/ui/form/styles";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { useAccountEmail } from "../hooks/useAccountEmail";
import { accountEmailApi } from "../api/account-email.api";
import { accountSecurityApi } from "../api/account-security.api";
import { accountError } from "../../credentials/lib/accountError";
import { CredentialConfirmationFields } from "../../credentials/components/CredentialConfirmationFields";

export function EmailChangeForm({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation();
  const query = useAccountEmail(sessionKey);
  const mfa = useQuery({
    queryKey: ["account-mfa", sessionKey],
    queryFn: ({ signal }) => accountSecurityApi.mfa(signal),
    retry: false,
    gcTime: 0,
  });
  const [open, setOpen] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const guard = useUnsavedChanges(!!(email || password || code));
  const current = () => {
    const state = useAuthStore.getState();
    return `${state.user?.id}:${state.sessionVersion}` === sessionKey;
  };
  const ready =
    query.data?.mailReady &&
    query.data.publicUrlReady &&
    query.data.changeAvailable;
  return (
    <div className="space-y-3 border-t border-border-subtle/70 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium">
          {t("profile.account.emailChangeTitle")}
        </h3>
        <button
          type="button"
          className={formStyles.secondary}
          disabled={!ready || busy}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {t("profile.account.changeEmail")}
        </button>
      </div>
      {!query.isPending && !query.isError && !query.data?.changeAvailable && (
        <p className="text-sm text-status-warning">
          {t("profile.account.errors.migration")}
        </p>
      )}
      {query.data?.pending && (
        <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
          <p className="break-all text-sm">
            {t("profile.account.pendingEmail")}{" "}
            <PrivateValue kind="email" value={query.data.pending.email} />
          </p>
          <button
            type="button"
            disabled={busy}
            className={formStyles.secondary}
            onClick={async () => {
              if (!current()) return;
              setBusy(true);
              setError("");
              try {
                await accountEmailApi.cancel(query.data!.pending!.id);
                if (current()) await query.refetch();
              } catch (reason) {
                if (current()) setError(accountError(reason, t));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t("profile.account.cancelEmail")}
          </button>
        </div>
      )}
      {open && (
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !ready || !current()) return;
            setBusy(true);
            setError("");
            setSaved(false);
            try {
              await accountEmailApi.request({
                email,
                confirmationPassword: password,
                ...(code ? { code } : {}),
              });
              if (!current()) return;
              setEmail("");
              setPassword("");
              setCode("");
              guard.markSaved();
              setOpen(false);
              setSaved(true);
              await query.refetch();
            } catch (reason) {
              if (current()) setError(accountError(reason, t));
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="text-xs leading-5 text-text-secondary">
            {t("profile.account.emailChangeHelp")}
          </p>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block space-y-2 text-sm">
              <span>{t("profile.account.newEmail")}</span>
              <input
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={formStyles.input}
              />
            </label>
            <CredentialConfirmationFields
              password={password}
              code={code}
              onPassword={setPassword}
              onCode={setCode}
              mfaEnabled={mfa.data?.enabled ?? false}
            />
          </fieldset>
          <div className={formStyles.actions}>
            <button
              className={formStyles.primary}
              disabled={
                busy || !password || !mfa.data || (mfa.data.enabled && !code)
              }
            >
              {t("profile.account.sendEmailChange")}
            </button>
          </div>
        </form>
      )}
      {saved && (
        <p role="status" className="text-sm text-status-success">
          {t("profile.account.emailChangeQueued")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {error}
        </p>
      )}
    </div>
  );
}
