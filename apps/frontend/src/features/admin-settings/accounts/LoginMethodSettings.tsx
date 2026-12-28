import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import {
  adminMethods,
  type AdminLoginMethods,
} from "@/features/auth/methods/loginMethods.api";
export function LoginMethodSettings() {
  const { t } = useTranslation();
  const canWrite = useAuthStore((state) =>
    state.user?.permissions.includes("security:manage"),
  );
  const [data, setData] = useState<AdminLoginMethods | null>(null),
    [error, setError] = useState(false),
    [saved, setSaved] = useState(false),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [secrets, setSecrets] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    adminMethods()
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
  const save = async (id?: string) => {
    if (!data || busy) return;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      const confirmation = { confirmationPassword: password, code };
      if (id) {
        const provider = data.providers.find((item) => item.id === id)!;
        await api.patch(
          `/admin/authentication-methods/providers/${encodeURIComponent(id)}`,
          {
            enabled: provider.enabled,
            clientId: provider.clientId,
            revision: provider.revision,
            ...(secrets[id] ? { clientSecret: secrets[id] } : {}),
            ...confirmation,
          },
        );
      } else
        await api.patch("/admin/authentication-methods", {
          enabled: data.settings.enabled,
          version: data.settings.version,
          ...confirmation,
        });
      setData((await adminMethods()).data);
      setSaved(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      setPassword("");
      setCode("");
      setSecrets({});
    }
  };
  const button =
    "rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50";
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t("auth.loginMethods.title")}</h2>
      <p className="text-sm text-text-secondary">
        {t("auth.loginMethods.adminHelp")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t("auth.loginMethods.operationError")}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-status-success">
          {t("auth.loginMethods.saved")}
        </p>
      )}
      {data && (
        <>
          <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={data.settings.enabled}
                disabled={!canWrite || busy || !data.settings.ready}
                onChange={(event) =>
                  setData({
                    ...data,
                    settings: {
                      ...data.settings,
                      enabled: event.target.checked,
                    },
                  })
                }
              />
              {t("auth.loginMethods.enablePasskeys")}
            </label>
            <p className="break-all text-xs text-text-secondary">
              {t("auth.loginMethods.origin")}: {data.settings.origin ?? "—"} ·{" "}
              {t("auth.loginMethods.rpId")}: {data.settings.rpId ?? "—"}
            </p>
            {!data.settings.ready && (
              <p className="text-sm text-status-warning">
                {t("auth.loginMethods.originRequired")}
              </p>
            )}
            <button
              type="button"
              className={button}
              disabled={!canWrite || busy || !password}
              onClick={() => void save()}
            >
              {t("auth.loginMethods.savePasskeys")}
            </button>
          </section>
          {!data.providers.length && (
            <p className="text-sm text-text-secondary">
              {t("auth.loginMethods.installProviders")}
            </p>
          )}
          {data.providers.map((provider) => (
            <section
              key={provider.id}
              className="space-y-3 rounded-xl border border-border bg-surface p-4"
            >
              <h3 className="font-medium">{provider.name}</h3>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={provider.enabled}
                  disabled={!canWrite || busy}
                  onChange={(event) =>
                    setData({
                      ...data,
                      providers: data.providers.map((item) =>
                        item.id === provider.id
                          ? { ...item, enabled: event.target.checked }
                          : item,
                      ),
                    })
                  }
                />
                {t("auth.loginMethods.enabled")}
              </label>
              <label className="block text-sm">
                {t("auth.loginMethods.clientId")}
                <input
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                  value={provider.clientId}
                  disabled={!canWrite || busy}
                  maxLength={255}
                  onChange={(event) =>
                    setData({
                      ...data,
                      providers: data.providers.map((item) =>
                        item.id === provider.id
                          ? { ...item, clientId: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                {t("auth.loginMethods.clientSecret")}
                <input
                  type="password"
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                  disabled={!canWrite || busy}
                  placeholder={
                    provider.hasSecret ? t("auth.loginMethods.secretSaved") : ""
                  }
                  value={secrets[provider.id] ?? ""}
                  maxLength={4096}
                  onChange={(event) =>
                    setSecrets({
                      ...secrets,
                      [provider.id]: event.target.value,
                    })
                  }
                />
              </label>
              <p className="break-all text-xs text-text-secondary">
                {t("auth.loginMethods.callback")}: {provider.redirectUri ?? "—"}
              </p>
              <p className="text-xs text-text-secondary">
                {t("auth.loginMethods.callbackHelp")}
              </p>
              {!provider.keyReady && (
                <p className="text-sm text-status-warning">
                  {t("auth.loginMethods.keyRequired")}
                </p>
              )}
              <button
                type="button"
                className={button}
                disabled={!canWrite || busy || !password}
                onClick={() => void save(provider.id)}
              >
                {t("auth.loginMethods.saveProvider")}
              </button>
            </section>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              {t("auth.loginMethods.password")}
              <input
                type="password"
                autoComplete="current-password"
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="text-sm">
              {t("auth.loginMethods.mfaCode")}
              <input
                autoComplete="one-time-code"
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
          </div>
        </>
      )}
    </div>
  );
}
