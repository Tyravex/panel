import { useEffect, useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import {
  startRegistration,
  browserSupportsWebAuthn,
} from "@simplewebauthn/browser";
import { useTranslation } from "react-i18next";
import type { AccountLoginMethods } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { api } from "@/shared/api/client";
import { accountMethods } from "@/features/auth/methods/loginMethods.api";
export function LoginMethodsCard() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<AccountLoginMethods | null>(null),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [name, setName] = useState("");
  useEffect(() => {
    let active = true;
    accountMethods()
      .then((result) => {
        if (active) setData(result.data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const confirmation = { confirmationPassword: password, code };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await work();
      setData((await accountMethods()).data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      setPassword("");
      setCode("");
    }
  };
  const add = () =>
    run(async () => {
      const { data: ceremony } = await api.post<{
        token: string;
        options: Parameters<typeof startRegistration>[0]["optionsJSON"];
      }>("/user/security/login-methods/passkeys/options", {
        ...confirmation,
        name: name || t("auth.loginMethods.newPasskey"),
      });
      const credential = await startRegistration({
        optionsJSON: ceremony.options,
      });
      await api.post("/user/security/login-methods/passkeys/verify", {
        token: ceremony.token,
        credential,
      });
      setName("");
    });
  const link = (id: string) =>
    run(async () => {
      const result = await api.post<{ url: string }>(
        `/user/security/login-methods/providers/${encodeURIComponent(id)}/link`,
        confirmation,
      );
      window.location.assign(result.data.url);
    });
  const remove = (kind: string, id: string) =>
    run(async () => {
      await api.delete(
        `/user/security/login-methods/${kind}/${encodeURIComponent(id)}`,
        { data: confirmation },
      );
    });
  const button =
    "rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50";
  return (
    <section
      id="login-methods"
      className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <KeyRound size={18} />
        <h2 className="font-semibold">{t("auth.loginMethods.title")}</h2>
      </div>
      <p className="text-sm text-text-secondary">
        {t("auth.loginMethods.accountHelp")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t("auth.loginMethods.operationError")}
        </p>
      )}
      {!data && !error && <p>{t("auth.loginMethods.loading")}</p>}
      {data && (
        <>
          {!data.settings.enabled && (
            <p className="text-sm text-text-secondary">
              {t("auth.loginMethods.disabled")}
            </p>
          )}
          {data.passkeys.map((key) => (
            <div
              key={key.id}
              className="flex items-center justify-between gap-3 border-b border-border py-3"
            >
              <div>
                <p className="text-sm font-medium">{key.name}</p>
                <p className="text-xs text-text-secondary">
                  {t("auth.loginMethods.lastUsed", {
                    date: key.lastUsedAt
                      ? new Date(key.lastUsedAt).toLocaleString(
                          i18n.resolvedLanguage ?? i18n.language,
                        )
                      : t("auth.loginMethods.never"),
                  })}
                </p>
              </div>
              <button
                type="button"
                className={button}
                aria-label={t("auth.loginMethods.removeNamed", {
                  name: key.name,
                })}
                disabled={busy || !password}
                onClick={() => void remove("passkeys", key.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {data.identities.map((identity) => (
            <div
              key={identity.id}
              className="flex items-center justify-between gap-3 border-b border-border py-3"
            >
              <div>
                <p className="text-sm font-medium">
                  {data.providers.find(
                    (provider) => provider.id === identity.providerId,
                  )?.name ?? identity.providerId}
                </p>
                <p className="text-xs text-text-secondary">
                  <PrivateValue kind="email" value={identity.label} />
                </p>
              </div>
              <button
                type="button"
                className={button}
                disabled={busy || !password}
                onClick={() => void remove("identities", identity.id)}
              >
                {t("auth.loginMethods.unlink")}
              </button>
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              {t("auth.loginMethods.password")}
              <input
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="text-sm">
              {t("auth.loginMethods.mfaCode")}
              <input
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
          </div>
          {data.settings.enabled && (
            <div className="flex flex-wrap gap-2">
              <input
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                maxLength={64}
                aria-label={t("auth.loginMethods.name")}
                placeholder={t("auth.loginMethods.name")}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button
                type="button"
                className={button}
                disabled={
                  busy ||
                  !password ||
                  !data.settings.ready ||
                  !browserSupportsWebAuthn()
                }
                onClick={() => void add()}
              >
                {t("auth.loginMethods.addPasskey")}
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {data.providers
              .filter(
                (provider) =>
                  provider.enabled &&
                  provider.ready &&
                  !data.identities.some(
                    (identity) => identity.providerId === provider.id,
                  ),
              )
              .map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  className={button}
                  disabled={busy || !password}
                  onClick={() => void link(provider.id)}
                >
                  {t("auth.loginMethods.linkWith", { provider: provider.name })}
                </button>
              ))}
          </div>
        </>
      )}
    </section>
  );
}
