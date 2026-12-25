import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { accountSecurityApi } from "../api/account-security.api";
import { SecurityCard } from "./SecurityCard";
import { formStyles } from "@/shared/ui/form/styles";

export function MfaSettings({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation();
  const privateSecrets = usePrivateValue("secret");
  const query = useQuery({
    queryKey: ["account-mfa", sessionKey],
    queryFn: ({ signal }) => accountSecurityApi.mfa(signal),
    retry: false,
    gcTime: 0,
  });
  const [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const act = async (
    operation: "setup" | "confirm" | "disable" | "regenerate",
  ) => {
    setBusy(true);
    setError(false);
    try {
      if (operation === "setup")
        setSetup(await accountSecurityApi.setup(password));
      else if (operation === "confirm") {
        setCodes((await accountSecurityApi.confirm(code)).recoveryCodes);
        setSetup(null);
        await query.refetch();
      } else if (operation === "regenerate")
        setCodes(
          (await accountSecurityApi.regenerate(password, code)).recoveryCodes,
        );
      else {
        await accountSecurityApi.disable(password, code);
        await api.post("/auth/logout").catch(() => undefined);
        window.location.assign("/login");
        return;
      }
      setPassword("");
      setCode("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const data = query.data;
  return (
    <SecurityCard
      title={t("profile.security.mfaTitle")}
      aside={
        query.data && (
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${query.data.enabled ? "border-status-success/25 bg-status-success/10 text-status-success" : "border-status-danger/25 bg-status-danger/10 text-status-danger"}`}
          >
            {t(
              query.data.enabled
                ? "profile.security.enabled"
                : "profile.security.disabled",
            )}
          </span>
        )
      }
    >
      <p className="text-sm text-text-secondary">
        {t("profile.security.mfaHelp")}
      </p>
      {query.isPending ? (
        <p>{t("common.loading")}</p>
      ) : query.isError ? (
        <p role="alert">{t("profile.security.error")}</p>
      ) : (
        <>
          {!data?.enrollmentEnabled && !data?.enabled && (
            <p>{t("profile.security.enrollmentOff")}</p>
          )}
          {!data?.keyReady && (
            <p className="text-status-warning">
              {t("profile.security.keyMissing")}
            </p>
          )}
          {data?.enabled && (
            <p className="text-sm">
              {t("profile.security.codesRemaining", {
                count: data.recoveryCodesRemaining,
              })}
            </p>
          )}
          {((data?.enrollmentEnabled && data.keyReady) || data?.enabled) && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  className={formStyles.secondary}
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {t(
                    expanded
                      ? "profile.workspace.closeMfa"
                      : "profile.workspace.manageMfa",
                  )}
                </button>
              </div>
              {expanded && (
                <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-2 text-sm">
                    {t("profile.security.password")}
                    <input
                      className={formStyles.input}
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </label>
                  {setup && (
                    <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-sm">
                        {t("profile.security.setupHelp")}
                      </p>
                      <PrivateField kind="secret">
                        <code className="block break-all select-all text-lg">
                          {setup.secret}
                        </code>
                        <a
                          className="inline-block text-sm text-primary underline"
                          href={setup.uri}
                        >
                          {t("profile.security.openAuthenticator")}
                        </a>
                      </PrivateField>
                    </div>
                  )}
                  {(setup || data?.enabled) && (
                    <label className="block space-y-2 text-sm">
                      {t("auth.security.code")}
                      <input
                        className={formStyles.input}
                        type={privateSecrets ? "password" : "text"}
                        maxLength={128}
                        autoComplete="one-time-code"
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                      />
                    </label>
                  )}
                  <div className="flex flex-wrap items-end justify-end gap-3 sm:col-span-2">
                    {!data?.enabled ? (
                      <button
                        type="button"
                        className={formStyles.secondary}
                        disabled={busy || (setup ? !code : !password)}
                        onClick={() => void act(setup ? "confirm" : "setup")}
                      >
                        {t(
                          setup
                            ? "profile.security.confirm"
                            : "profile.security.setup",
                        )}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy || !password || !code}
                          className={formStyles.secondary}
                          onClick={() => void act("regenerate")}
                        >
                          {t("profile.security.regenerate")}
                        </button>
                        <button
                          type="button"
                          disabled={busy || !password || !code}
                          className={formStyles.secondary}
                          onClick={() => void act("disable")}
                        >
                          {t("profile.security.disableMfa")}
                        </button>
                      </>
                    )}
                  </div>
                </fieldset>
              )}
            </div>
          )}
        </>
      )}
      {codes.length > 0 && (
        <div className="space-y-4 rounded-xl border border-status-warning/40 p-4">
          <p>{t("profile.security.recoveryHelp")}</p>
          <PrivateField kind="secret">
            <div className="grid gap-2 font-mono text-sm sm:grid-cols-2">
              {codes.map((value) => (
                <code key={value} className="select-all">
                  {value}
                </code>
              ))}
            </div>
          </PrivateField>
          <button
            className={formStyles.secondary}
            type="button"
            onClick={() => setCodes([])}
          >
            {t("profile.security.savedCodes")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-status-danger">
          {t("profile.security.error")}
        </p>
      )}
    </SecurityCard>
  );
}
