import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccountApiKey, AccountSshKey } from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { apiScopeLabels } from "../config/apiScopes";
export function CredentialList({
  items,
  onRevoke,
}: {
  items: (AccountApiKey | AccountSshKey)[];
  onRevoke: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    // Expiration must update even if no request or user interaction rerenders the list.
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!items.length)
    return (
      <p className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-secondary">
        {t("profile.account.noKeys")}
      </p>
    );
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const api = "scopes" in item;
        const inactive =
          api && (item.revokedAt !== null || Date.parse(item.expiresAt) <= now);
        return (
          <li
            key={item.id}
            className="space-y-3 rounded-xl border border-border-subtle p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="break-words font-semibold">{item.label}</p>
                <p className="break-all font-mono text-xs text-text-secondary">
                  {api ? item.prefix : item.fingerprint}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg px-2 py-1 text-xs ${inactive ? "bg-status-danger/10 text-status-danger" : "bg-status-success/10 text-status-success"}`}
                >
                  {t(
                    inactive
                      ? "profile.account.inactive"
                      : "profile.account.active",
                  )}
                </span>
                {!inactive && (
                  <button
                    type="button"
                    className={formStyles.secondary}
                    onClick={() => onRevoke(item.id)}
                  >
                    {t("profile.account.revoke")}
                  </button>
                )}
              </div>
            </div>
            {api ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {item.scopes.map((scope) => (
                    <span
                      key={scope}
                      className="rounded-lg bg-primary/10 px-2 py-1 text-xs text-primary"
                    >
                      {t(
                        `profile.account.scopesLabels.${apiScopeLabels[scope]}`,
                      )}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-text-secondary">
                  {t("profile.account.expiresAt")}:{" "}
                  {new Date(item.expiresAt).toLocaleString(i18n.language)} ·{" "}
                  {t("profile.account.serviceCount", {
                    count: item.serviceIds.length,
                  })}
                </p>
              </>
            ) : (
              <details className="text-xs">
                <summary className="cursor-pointer text-primary">
                  {t("profile.account.publicKey")}
                </summary>
                <code className="mt-2 block break-all rounded-lg bg-background p-3">
                  {item.publicKey}
                </code>
              </details>
            )}
            <p className="text-xs text-text-secondary">
              {t("profile.account.lastUsed")}:{" "}
              {item.lastUsedAt
                ? new Date(item.lastUsedAt).toLocaleString(i18n.language)
                : t("profile.account.never")}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
