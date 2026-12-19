import { useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser";
import type { MethodLoginResult } from "@shared/types";
import { api } from "@/shared/api/client";
import {
  consumeMethodResult,
  publicMethods,
  type PublicLoginMethods,
} from "./loginMethods.api";
export function AlternativeLogin({
  onResult,
}: {
  onResult: (result: MethodLoginResult) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [methods, setMethods] = useState<PublicLoginMethods | null>(null),
    [busy, setBusy] = useState(() =>
      window.location.hash.startsWith("#method-result="),
    ),
    [error, setError] = useState(
      () =>
        window.location.hash.startsWith("#method-") &&
        !window.location.hash.startsWith("#method-result="),
    );
  const consumed = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    publicMethods(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted)
          setMethods({
            passkeys: data.passkeys === true,
            providers: Array.isArray(data.providers)
              ? data.providers
                  .filter(
                    (item) =>
                      typeof item.id === "string" &&
                      typeof item.name === "string",
                  )
                  .slice(0, 10)
              : [],
          });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (consumed.current) return;
    const fragment = window.location.hash;
    if (!fragment.startsWith("#method-")) return;
    consumed.current = true;
    // Completion proofs are one-time and removed before any subsequent navigation.
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    if (!fragment.startsWith("#method-result=")) return;
    const token = fragment.slice("#method-result=".length);
    consumeMethodResult(token)
      .then(({ data }) => onResult(data))
      .catch(() => setError(true))
      .finally(() => setBusy(false));
  }, [onResult]);
  const passkey = async () => {
    setBusy(true);
    setError(false);
    try {
      const { data } = await api.post<{
        token: string;
        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
      }>("/auth/methods/passkeys/options");
      const credential = await startAuthentication({
        optionsJSON: data.options,
      });
      const result = await api.post<MethodLoginResult>(
        "/auth/methods/passkeys/verify",
        { token: data.token, credential },
      );
      await onResult(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const provider = async (id: string) => {
    setBusy(true);
    setError(false);
    try {
      const { data } = await api.post<{ url: string }>(
        `/auth/methods/providers/${encodeURIComponent(id)}/start`,
      );
      window.location.assign(data.url);
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  if (!methods?.passkeys && !methods?.providers.length && !error) return null;
  return (
    <div className="mt-5 space-y-3 border-t border-border pt-4">
      <p className="text-xs text-text-secondary">
        {t("auth.loginMethods.otherMethods")}
      </p>
      <div className="flex flex-wrap gap-2">
        {methods?.passkeys && (
          <button
            type="button"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            disabled={busy || !browserSupportsWebAuthn()}
            onClick={() => void passkey()}
          >
            <KeyRound size={15} />
            {t("auth.loginMethods.passkey")}
          </button>
        )}
        {methods?.providers.map((item) => (
          <button
            key={item.id}
            type="button"
            className="rounded-lg border border-border px-3 py-2 text-sm"
            disabled={busy}
            onClick={() => void provider(item.id)}
          >
            {t("auth.loginMethods.loginWith", { provider: item.name })}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t("auth.loginMethods.error")}
        </p>
      )}
    </div>
  );
}
