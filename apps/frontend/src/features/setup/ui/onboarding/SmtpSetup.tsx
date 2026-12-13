import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MailSettings } from "@shared/types";
import { ConfigurationEditor } from "@/features/admin-settings/system/components/ConfigurationEditor";
import { useConfiguration } from "@/features/admin-settings/system/hooks/useConfiguration";
import { setupSecurityApi } from "../../api/setup-security.api";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupButton, setupField } from "../setupStyles";
function SmtpCredential({ sessionKey }: { sessionKey: string }) {
  const { t } = useSetupTranslation();
  const config = useConfiguration("mail", sessionKey);
  const mail = config.data?.value as MailSettings | undefined;
  const status = useQuery({
    queryKey: ["setup-smtp-credential", sessionKey],
    queryFn: ({ signal }) => setupSecurityApi.smtpStatus(signal),
    retry: false,
    gcTime: 0,
  });
  const [password, setPassword] = useState(""),
    [confirmationPassword, setConfirmationPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [notice, setNotice] = useState("");
  const act = async (operation: "save" | "verify" | "remove") => {
    if (
      busy ||
      !mail?.host ||
      !confirmationPassword ||
      (operation === "save" && (!mail.username || !password))
    )
      return;
    setBusy(true);
    setError(false);
    setNotice("");
    try {
      if (operation === "save") {
        await setupSecurityApi.saveSmtp({
          host: mail.host,
          username: mail.username,
          password,
          confirmationPassword,
        });
        setNotice("credentialSaved");
      } else if (operation === "verify") {
        await setupSecurityApi.verifySmtp(confirmationPassword);
        setNotice("connectionVerified");
      } else {
        await setupSecurityApi.removeSmtp(confirmationPassword);
        setNotice("credentialRemoved");
      }
      await status.refetch();
    } catch {
      setError(true);
    } finally {
      setPassword("");
      setConfirmationPassword("");
      setBusy(false);
    }
  };
  return (
    <form
      className="space-y-4 rounded-xl border border-border-subtle p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void act(mail?.username ? "save" : "verify");
      }}
    >
      <h3 className="font-semibold">{t("smtpCredential")}</h3>
      <p className="text-sm text-text-secondary">{t("credentialHelp")}</p>
      {status.data && (
        <p role="status">
          {t(
            status.data.configured
              ? "credentialConfigured"
              : "credentialMissing",
          )}
        </p>
      )}
      {status.isError && <p role="alert">{t("loadError")}</p>}
      {!mail?.host ? (
        <p className="text-sm text-amber-300">{t("saveMailFirst")}</p>
      ) : (
        <p className="break-all text-sm">
          <span>{mail.host}</span>
          {mail.username && <span className="ml-3">{mail.username}</span>}
        </p>
      )}
      {mail?.host && !mail.username && (
        <p className="text-sm text-text-secondary">{t("smtpNoAuth")}</p>
      )}
      <fieldset disabled={busy || !mail?.host} className="space-y-4">
        {!!mail?.username && (
          <label className="block">
            {t("smtpCredential")}
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              maxLength={1024}
              onChange={(event) => setPassword(event.target.value)}
              className={setupField}
            />
          </label>
        )}
        <label className="block">
          {t("confirmationPassword")}
          <input
            type="password"
            autoComplete="current-password"
            value={confirmationPassword}
            onChange={(event) => setConfirmationPassword(event.target.value)}
            className={setupField}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          {!!mail?.username && (
            <button
              type="submit"
              disabled={busy || !password || !confirmationPassword}
              className={setupButton}
            >
              {t("saveCredential")}
            </button>
          )}
          <button
            type="button"
            disabled={busy || !confirmationPassword}
            className={setupButton}
            onClick={() => void act("verify")}
          >
            {t("verifyConnection")}
          </button>
          {status.data?.source === "stored" && (
            <button
              type="button"
              disabled={busy || !confirmationPassword}
              className="text-rose-300 underline"
              onClick={() => void act("remove")}
            >
              {t("removeCredential")}
            </button>
          )}
        </div>
        <p className="text-xs text-text-secondary">
          {t("verifyConnectionHelp")}
        </p>
      </fieldset>
      {notice && <p role="status">{t(notice)}</p>}
      {error && <p role="alert">{t("itemError")}</p>}
    </form>
  );
}
export function SmtpSetup({
  sessionKey,
  permissions,
}: {
  sessionKey: string;
  permissions: readonly string[];
}) {
  const { t } = useSetupTranslation();
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("configureSmtp")}</h2>
      <p className="text-sm text-text-secondary">{t("smtpSecretHelp")}</p>
      <ConfigurationEditor
        section="mail"
        sessionKey={sessionKey}
        permissions={permissions}
      />
      <SmtpCredential sessionKey={sessionKey} />
    </section>
  );
}
