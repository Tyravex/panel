import { useEffect, useEffectEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { gameError } from "../lib/gameError";
import { gameConfigurationApi as api } from "../api/gameConfigurationApi";
import { useAuthStore } from "@/shared/session/model/auth.store";

export function HytaleAuthorizationCard({
  serviceId,
  disabled,
  onSaved,
}: {
  serviceId: string;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["service-hytale-authorization", serviceId, userId],
    enabled: userId !== undefined,
    queryFn: ({ signal }) => api.authorization(serviceId, signal),
    retry: false,
  });
  const pending = query.data?.find((row) => row.pending);
  const purpose = pending?.purpose;
  const intervalSeconds = pending?.pending?.intervalSeconds;
  const refreshed = useEffectEvent(async () => {
    await query.refetch();
    await onSaved();
  });
  useEffect(() => {
    if (!purpose || !intervalSeconds || disabled) return;
    const controller = new AbortController();
    let polling = false;
    const timer = window.setInterval(() => {
      if (polling || document.hidden) return;
      polling = true;
      void api
        .poll(serviceId, purpose, controller.signal)
        .then(async () => {
          if (controller.signal.aborted) return;
          await refreshed();
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setError(gameError(e, t));
            window.clearInterval(timer);
          }
        })
        .finally(() => {
          polling = false;
        });
    }, intervalSeconds * 1000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [serviceId, purpose, intervalSeconds, disabled, t]);
  async function action(run: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await run();
      await client.invalidateQueries({
        queryKey: ["service-hytale-authorization", serviceId],
      });
      await onSaved();
    } catch (e) {
      setError(gameError(e, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <ShieldCheck size={18} />
        {t("services.games.hytale.authorization")}
      </h3>
      <p className="text-sm text-text-secondary">
        {t("services.games.hytale.authorizationHelp")}
      </p>
      {(error || query.isError) && (
        <p role="alert" className="text-red-400">
          {error || gameError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {(
          query.data ??
          (query.isPending
            ? []
            : [
                { purpose: "download" as const, connected: false },
                { purpose: "server" as const, connected: false },
              ])
        ).map((row: import("@shared/types").HytaleAuthorizationStatus) => (
          <div
            key={row.purpose}
            className="space-y-3 rounded-lg border border-border-subtle p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-medium">
                {t(`services.games.hytale.purposes.${row.purpose}`)}
              </h4>
              <span
                className={
                  row.connected ? "text-emerald-300" : "text-amber-300"
                }
              >
                {t(
                  row.connected
                    ? "services.games.hytale.connected"
                    : "services.games.hytale.notConnected",
                )}
              </span>
            </div>
            {row.username && <p>{row.username}</p>}
            {row.profiles && (
              <div className="flex flex-wrap gap-2">
                {row.profiles.map((profile) => (
                  <button
                    key={profile.uuid}
                    type="button"
                    className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
                    disabled={disabled || busy}
                    onClick={() =>
                      void action(() =>
                        api.selectProfile(serviceId, profile.uuid),
                      )
                    }
                  >
                    {t("services.games.hytale.selectProfile", {
                      name: profile.username,
                    })}
                  </button>
                ))}
              </div>
            )}
            {row.pending && (
              <div className="space-y-2">
                <p className="select-all font-mono text-lg tracking-wider">
                  {row.pending.userCode}
                </p>
                <a
                  href={row.pending.verificationUri}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-primary"
                >
                  {t("services.games.hytale.openAuthorization")}
                  <ExternalLink size={14} />
                </a>
                <p className="text-xs text-text-secondary">
                  {t("services.games.hytale.waiting")}
                </p>
              </div>
            )}
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
              disabled={disabled || busy}
              onClick={() =>
                void action(() =>
                  row.connected || row.profiles || row.pending
                    ? api.disconnect(serviceId, row.purpose)
                    : api.begin(serviceId, row.purpose),
                )
              }
            >
              {t(
                row.connected || row.profiles || row.pending
                  ? "services.games.hytale.disconnect"
                  : "services.games.hytale.connect",
              )}
            </button>
          </div>
        ))}
      </div>
      <p className="text-xs text-text-secondary">
        {t("services.games.hytale.disconnectHelp")}
      </p>
    </section>
  );
}
