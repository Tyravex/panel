import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isApplicationEnvironmentKey } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useBotAvatar } from "./hooks/useBotIdentity";
import { useBotIdentitySelection } from "./model/botIdentitySelection.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useServicePermission } from "../access/ServiceAccessContext";

export function BotIdentitySettings({ id }: { id: string }) {
  const canManage = useServicePermission("service:appearance:manage");
  const { t } = useTranslation(),
    userId = useAuthStore((state) => state.user?.id);
  const identity = useBotAvatar(id),
    select = useBotIdentitySelection((state) => state.select);
  const [source, setSource] = useState(identity.selection.source),
    [key, setKey] = useState(identity.selection.key ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const changed =
    source !== identity.selection.source ||
    key !== (identity.selection.key ?? "");
  const guard = useUnsavedChanges(changed);
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">
            {t("services.identity.title")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("services.identity.help")}
          </p>
        </div>
        {identity.url && (
          <img
            src={identity.url}
            alt={identity.data?.name ?? ""}
            className="size-20 rounded-2xl object-cover"
          />
        )}
      </div>
      <p
        role="status"
        className="rounded-xl border border-border-subtle bg-background px-4 py-3 text-sm"
      >
        {identity.isPending
          ? t("common.loading")
          : identity.data?.refreshing
            ? t("services.identity.refreshing")
            : t(
                `services.identity.status.${identity.data?.status ?? "REMOTE_UNAVAILABLE"}`,
              )}
      </p>
      {identity.data?.stale && (
        <p className="text-xs text-text-secondary">
          {t("services.identity.cached")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2 text-sm">
          <span>{t("services.identity.source")}</span>
          <select
            disabled={!canManage}
            value={source}
            onChange={(event) => setSource(event.target.value as typeof source)}
            className="block w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            {["auto", "panel", "file"].map((value) => (
              <option key={value} value={value}>
                {t(`services.identity.sources.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm">
          <span>{t("services.live.variableName")}</span>
          <input
            disabled={!canManage}
            value={key}
            onChange={(event) => setKey(event.target.value.toUpperCase())}
            maxLength={64}
            placeholder="TOKEN"
            className="block w-full rounded-xl border border-border-subtle bg-background p-3 font-mono"
          />
          <span className="block text-xs text-text-secondary">
            {t("services.identity.keyHelp")}
          </span>
        </label>
      </div>
      <p className="text-xs text-text-secondary">
        {t("services.identity.local")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {t("services.identity.refreshFailed")}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={
            !canManage ||
            !changed ||
            (!!key && !isApplicationEnvironmentKey(key))
          }
          onClick={() => {
            if (userId && canManage)
              select(userId, id, { source, ...(key ? { key } : {}) });
            guard.markSaved();
          }}
          className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {t("common.save")}
        </button>
        <button
          type="button"
          disabled={busy || identity.isFetching || changed}
          onClick={() => {
            setBusy(true);
            setError(false);
            void identity
              .refresh()
              .catch(() => setError(true))
              .finally(() => setBusy(false));
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
        >
          <RefreshCw size={16} />
          {t("services.identity.refresh")}
        </button>
      </div>
    </section>
  );
}
