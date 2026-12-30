import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { nativeArchiveRecipe, type GameVariable } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { ownerServiceEnvironmentApi } from "../../api/serviceEnvironmentApi";
import { gameConfigurationApi } from "../api/gameConfigurationApi";
import { gameError } from "../lib/gameError";

/** Fixed recipe fields are public; persisted secrets are replaced explicitly and never fetched. */
export function ReviewedGameConfiguration({
  serviceId,
  recipe,
  disabled,
  onSaved,
}: {
  serviceId: string;
  recipe: {
    id: string;
    eggKey: string;
    name: string;
    variables: GameVariable[];
  };
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.user?.id);
  const [changes, setChanges] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const guard = useUnsavedChanges(Object.keys(changes).length > 0);
  const query = useQuery({
    queryKey: ["service-game-configuration", serviceId, userId],
    queryFn: ({ signal }) =>
      gameConfigurationApi.configuration(serviceId, signal),
    enabled: userId !== undefined,
    retry: false,
  });
  const locked = disabled || busy || !query.data?.canManage;
  const isArchive = !!nativeArchiveRecipe(recipe.eggKey);
  const recipeHelp = t(
    `services.${isArchive ? "nativeGames" : "steamGames"}.recipes.${recipe.id}.help`,
    {
      defaultValue: "",
    },
  );
  async function save() {
    setBusy(true);
    setError("");
    try {
      await ownerServiceEnvironmentApi.save(serviceId, changes);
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
    <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
      <h3 className="font-semibold">{recipe.name}</h3>
      <p className="text-sm text-text-secondary">
        {t(
          isArchive ? "services.nativeGames.help" : "services.steamGames.help",
        )}
      </p>
      {recipeHelp && (
        <p className="text-sm text-text-secondary">{recipeHelp}</p>
      )}
      {(error || query.isError) && (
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
              {recipe.variables.map((field) => {
                const secretStored =
                  query.data.secretPresence?.[field.name] ??
                  (field.secret && query.data.passwordConfigured);
                const value =
                  changes[field.name] ??
                  (field.secret
                    ? ""
                    : (query.data.values[field.name] ?? field.default));
                return (
                  <label key={field.name} className="space-y-1 text-sm">
                    <span className="block">
                      {t(
                        field.name === "SERVER_PASSWORD"
                          ? "services.games.fields.SDTD_PASSWORD"
                          : field.name === "MAX_PLAYERS"
                            ? "services.games.fields.SDTD_MAX_PLAYERS"
                            : `services.${isArchive ? "nativeGames" : "steamGames"}.fields.${field.name}`,
                        {
                          defaultValue: field.name,
                        },
                      )}
                    </span>
                    {field.choices ? (
                      <select
                        value={value}
                        disabled={locked}
                        className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
                        onChange={(e) =>
                          setChanges({
                            ...changes,
                            [field.name]: e.target.value,
                          })
                        }
                      >
                        {field.choices.map((choice) => (
                          <option key={choice} value={choice}>
                            {choice === "true"
                              ? t("common.yes")
                              : choice === "false"
                                ? t("common.no")
                                : choice}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled={locked}
                        type={
                          field.secret
                            ? "password"
                            : field.min !== undefined
                              ? "number"
                              : "text"
                        }
                        min={field.min}
                        max={field.max}
                        autoComplete={field.secret ? "new-password" : undefined}
                        placeholder={
                          field.secret
                            ? t(
                                secretStored
                                  ? "services.steamGames.secretStored"
                                  : "services.steamGames.secretOptional",
                              )
                            : undefined
                        }
                        value={value}
                        className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
                        onChange={(e) =>
                          setChanges({
                            ...changes,
                            [field.name]: e.target.value,
                          })
                        }
                      />
                    )}
                    {field.secret && secretStored && (
                      <button
                        type="button"
                        disabled={locked}
                        className="text-xs text-red-400"
                        onClick={() =>
                          setChanges({ ...changes, [field.name]: null })
                        }
                      >
                        {t("services.steamGames.clearSecret")}
                      </button>
                    )}
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-text-secondary">
              {t("services.steamGames.portsManaged")}
            </p>
            <button
              type="button"
              disabled={locked || Object.keys(changes).length === 0}
              className="rounded-lg bg-primary px-4 py-2 text-white disabled:opacity-40"
              onClick={() => void save()}
            >
              {t("common.save")}
            </button>
          </>
        )
      )}
    </section>
  );
}
