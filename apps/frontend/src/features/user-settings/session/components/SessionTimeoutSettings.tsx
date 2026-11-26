import { useState } from "react";
import { Clock3 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import {
  loadSessionIdle,
  saveSessionIdle,
  sessionIdleKey,
  sessionIdleChanged,
} from "@/features/auth/session-idle/sessionIdle.api";
export function SessionTimeoutSettings() {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: sessionIdleKey(userId, version),
    queryFn: ({ signal }) =>
      loadSessionIdle(signal, () =>
        client.getQueryData(sessionIdleKey(userId, version)),
      ),
    enabled: !!userId,
    staleTime: 30000,
  });
  const [draft, setDraft] = useState<number | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const value = draft === undefined ? query.data?.minutes : draft;
  const dirty = draft !== undefined && draft !== query.data?.minutes;
  const guard = useUnsavedChanges(dirty);
  return (
    <form
      className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !dirty) return;
        setBusy(true);
        setError(false);
        setSaved(false);
        void saveSessionIdle(value ?? null)
          .then((policy) => {
            if (
              useAuthStore.getState().user?.id !== userId ||
              useAuthStore.getState().sessionVersion !== version
            )
              return;
            client.setQueryData(sessionIdleKey(userId, version), policy);
            guard.markSaved();
            setDraft(undefined);
            setSaved(true);
            window.dispatchEvent(new CustomEvent(sessionIdleChanged));
          })
          .catch(() => setError(true))
          .finally(() => setBusy(false));
      }}
    >
      <div className="flex items-start gap-4">
        <span className="rounded-2xl bg-primary/15 p-3 text-primary">
          <Clock3 size={24} />
        </span>
        <div>
          <h2 className="text-xl font-semibold">{t("profile.idle.title")}</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("profile.idle.description")}
          </p>
        </div>
      </div>
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : (
        <label className="block max-w-xl space-y-2 text-sm font-medium">
          <span>{t("profile.idle.label")}</span>
          <select
            disabled={busy || !query.data}
            value={value ?? "off"}
            onChange={(event) => {
              setDraft(
                event.target.value === "off"
                  ? null
                  : Number(event.target.value),
              );
              setSaved(false);
            }}
            className="w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            <option value="off">{t("profile.idle.off")}</option>
            {[15, 30, 60, 240].map((minutes) => (
              <option
                key={minutes}
                value={minutes}
                disabled={
                  query.data?.maximumMinutes != null &&
                  minutes > query.data.maximumMinutes
                }
              >
                {t(`profile.idle.options.${minutes}`)}
              </option>
            ))}
            {value != null && ![15, 30, 60, 240].includes(value) && (
              <option value={value}>
                {t("profile.idle.policyMinutes", { count: value })}
              </option>
            )}
          </select>
        </label>
      )}
      <p className="text-xs leading-5 text-text-secondary">
        {t("profile.idle.hint")}
        {query.data?.maximumMinutes != null && (
          <span className="mt-2 block">
            {t("profile.idle.policyMaximum", {
              count: query.data.maximumMinutes,
            })}
          </span>
        )}
      </p>
      {(error || query.isError) && (
        <p role="alert" className="text-sm text-status-danger">
          {t("profile.idle.failed")}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-status-success">
          {t("profile.saved")}
        </p>
      )}
      <button
        disabled={!dirty || busy}
        className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-background disabled:opacity-50"
      >
        {t(busy ? "profile.saving" : "profile.save")}
      </button>
    </form>
  );
}
