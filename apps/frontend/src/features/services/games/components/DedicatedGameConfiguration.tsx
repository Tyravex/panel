import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { gameError } from "../lib/gameError";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { ownerServiceEnvironmentApi } from "../../api/serviceEnvironmentApi";
import { gameConfigurationApi } from "../api/gameConfigurationApi";
import { HytaleAuthorizationCard } from "./HytaleAuthorizationCard";
import { useAuthStore } from "@/shared/session/model/auth.store";

export function DedicatedGameConfiguration({
  serviceId,
  name,
  hytale,
  disabled,
  onSaved,
}: {
  serviceId: string;
  name: string;
  hytale: boolean;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const [changes, setChanges] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const guard = useUnsavedChanges(Object.keys(changes).length > 0);
  const query = useQuery({
    queryKey: ["service-game-configuration", serviceId, userId],
    enabled: userId !== undefined,
    queryFn: ({ signal }) =>
      gameConfigurationApi.configuration(serviceId, signal),
    retry: false,
  });
  const defaults: Record<string, string> = hytale
    ? { HYTALE_PATCHLINE: "release" }
    : {
        SDTD_SERVER_NAME: name,
        SDTD_GAME_NAME: "Tyravex",
        SDTD_WORLD: "Navezgane",
        SDTD_MAX_PLAYERS: "8",
        SDTD_BRANCH: "public",
        SDTD_PLATFORM: "epic",
      };
  const locked = disabled || busy || !query.data?.canManage;
  async function save() {
    setBusy(true);
    setError("");
    try {
      const values = {
        ...Object.fromEntries(
          Object.entries(defaults).filter(
            ([key]) => query.data?.values[key] === undefined,
          ),
        ),
        ...changes,
      };
      await ownerServiceEnvironmentApi.save(serviceId, values);
      setChanges({});
      guard.markSaved();
      await query.refetch();
      await onSaved();
    } catch (e) {
      setError(gameError(e, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
        <h3 className="font-semibold">
          {t(
            hytale
              ? "services.games.hytale.title"
              : "services.games.sevenDays.title",
          )}
        </h3>
        <p className="text-sm text-text-secondary">
          {t("services.games.configurationHelp")}
        </p>
        {(query.isError || error) && (
          <p role="alert" className="text-red-400">
            {error || gameError(query.error, t)}
          </p>
        )}
        {query.isPending ? (
          <p role="status">{t("common.loading")}</p>
        ) : (
          query.data && (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {Object.keys(defaults).map((key) => (
                  <label key={key} className="space-y-1 text-sm">
                    <span className="block">
                      {t(`services.games.fields.${key}`)}
                    </span>
                    {key === "HYTALE_PATCHLINE" || key === "SDTD_PLATFORM" ? (
                      <select
                        disabled={locked}
                        className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
                        value={
                          changes[key] ??
                          query.data.values[key] ??
                          defaults[key]
                        }
                        onChange={(e) =>
                          setChanges({ ...changes, [key]: e.target.value })
                        }
                      >
                        {key === "HYTALE_PATCHLINE" ? (
                          <>
                            <option value="release">
                              {t("services.games.hytale.release")}
                            </option>
                            <option value="pre-release">
                              {t("services.games.hytale.prerelease")}
                            </option>
                          </>
                        ) : (
                          <>
                            <option value="epic">
                              {t("services.games.sevenDays.epic")}
                            </option>
                            <option value="steam-only">
                              {t("services.games.sevenDays.steamOnly")}
                            </option>
                          </>
                        )}
                      </select>
                    ) : (
                      <input
                        type={key === "SDTD_MAX_PLAYERS" ? "number" : "text"}
                        min={key === "SDTD_MAX_PLAYERS" ? 1 : undefined}
                        max={key === "SDTD_MAX_PLAYERS" ? 64 : undefined}
                        disabled={locked}
                        className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
                        value={
                          changes[key] ??
                          query.data.values[key] ??
                          defaults[key]
                        }
                        onChange={(e) =>
                          setChanges({ ...changes, [key]: e.target.value })
                        }
                      />
                    )}
                    <span className="block text-xs text-text-secondary">
                      {t(`services.games.help.${key}`)}
                    </span>
                  </label>
                ))}
              </div>
              {!hytale &&
                (changes.SDTD_PLATFORM ?? query.data.values.SDTD_PLATFORM) ===
                  "steam-only" && (
                  <p
                    role="note"
                    className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-300"
                  >
                    {t("services.games.sevenDays.steamOnlyWarning")}
                  </p>
                )}
              {!hytale && (
                <label className="block space-y-1 text-sm">
                  <span>{t("services.games.fields.SDTD_PASSWORD")}</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    disabled={locked}
                    value={changes.SDTD_PASSWORD ?? ""}
                    placeholder={t(
                      query.data.passwordConfigured
                        ? "services.games.passwordStored"
                        : "services.games.passwordOptional",
                    )}
                    className="block w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
                    onChange={(e) =>
                      setChanges({ ...changes, SDTD_PASSWORD: e.target.value })
                    }
                  />
                  {query.data.passwordConfigured && (
                    <button
                      type="button"
                      disabled={locked}
                      className="text-red-400"
                      onClick={() =>
                        setChanges({ ...changes, SDTD_PASSWORD: null })
                      }
                    >
                      {t("services.games.clearPassword")}
                    </button>
                  )}
                </label>
              )}
              <button
                type="button"
                className="rounded-lg bg-primary px-4 py-2 text-white disabled:opacity-40"
                disabled={
                  locked ||
                  (Object.keys(changes).length === 0 &&
                    Object.keys(defaults).every(
                      (key) => query.data.values[key] !== undefined,
                    ))
                }
                onClick={() => void save()}
              >
                {t("common.save")}
              </button>
            </>
          )
        )}
      </section>
      {hytale && query.data?.isOwner && (
        <HytaleAuthorizationCard
          serviceId={serviceId}
          disabled={disabled || busy}
          onSaved={onSaved}
        />
      )}
      {hytale && query.data && !query.data.isOwner && (
        <p className="text-sm text-text-secondary">
          {t("services.games.hytale.ownerOnly")}
        </p>
      )}
    </div>
  );
}
