import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SecuritySettings } from "@shared/types";
import { MfaSettings } from "@/features/profile/security/components/MfaSettings";
import {
  useConfiguration,
  configurationKey,
} from "@/features/admin-settings/system/hooks/useConfiguration";
import { setupSecurityApi } from "../../api/setup-security.api";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupButton, setupField } from "../setupStyles";
export function OwnerMfaSetup({ sessionKey }: { sessionKey: string }) {
  const { t } = useSetupTranslation();
  const client = useQueryClient();
  const configuration = useConfiguration("security", sessionKey);
  const security = configuration.data?.value as SecuritySettings | undefined;
  const [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const allow = async () => {
    if (busy || !password || !configuration.data) return;
    setBusy(true);
    setError(false);
    try {
      await setupSecurityApi.enableMfaEnrollment({
        confirmationPassword: password,
        expectedVersion: configuration.data.version,
      });
      await Promise.all([
        client.invalidateQueries({
          queryKey: configurationKey("security", sessionKey),
        }),
        client.invalidateQueries({ queryKey: ["account-mfa", sessionKey] }),
      ]);
    } catch {
      setError(true);
    } finally {
      setPassword("");
      setBusy(false);
    }
  };
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("configureMfa")}</h2>
      <p className="text-sm text-text-secondary">{t("mfaOffHelp")}</p>
      {configuration.isError && <p role="alert">{t("loadError")}</p>}
      {security && !security.mfaEnabled && (
        <form
          className="space-y-3 rounded-xl border border-border-subtle p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void allow();
          }}
        >
          <label className="block">
            {t("confirmationPassword")}
            <input
              className={setupField}
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            className={setupButton}
            disabled={busy || !password}
            type="submit"
          >
            {t("enableEnrollment")}
          </button>
        </form>
      )}
      {error && <p role="alert">{t("itemError")}</p>}
      <MfaSettings sessionKey={sessionKey} />
    </section>
  );
}
