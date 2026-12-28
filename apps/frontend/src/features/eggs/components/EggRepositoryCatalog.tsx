import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type {
  EggRepositoryDefinition,
  EggRepositoryPreview,
} from "@shared/types";
import { eggsApi } from "../api/eggsApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { isNewerEggVersion } from "../catalog/egg-version";
import {
  eggMarketplaceState,
  latestMarketplaceEntries,
  type MarketplaceFilter,
} from "../catalog/egg-marketplace-state";
import { EggMarketplaceCard } from "../catalog/EggMarketplaceCard";

export const EggRepositoryCatalog = ({
  repositoryId,
  enabled,
  eggKey,
  currentVersion,
  onImported,
  onBusyChange,
  autoLoad = false,
  onUpdateRequest,
}: {
  repositoryId: string;
  enabled: boolean;
  eggKey?: string;
  currentVersion?: string;
  onImported?: () => void;
  onBusyChange?: (busy: boolean) => void;
  autoLoad?: boolean;
  onUpdateRequest?: (eggKey: string, currentVersion: string) => void;
}) => {
  const { t } = useTranslation();
  const canImport = useAuthStore(
    (state) => !!state.user?.permissions?.includes("egg:import"),
  );
  const canEnable = useAuthStore((state) =>
    ["egg:import", "egg:manage"].every((permission) =>
      state.user?.permissions?.includes(permission),
    ),
  );
  const [preview, setPreview] = useState<EggRepositoryPreview | null>(null);
  const [enableNew, setEnableNew] = useState(canEnable);
  const [definitions, setDefinitions] = useState<EggRepositoryDefinition[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MarketplaceFilter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [imported, setImported] = useState<EggRepositoryDefinition[]>([]);
  const loaded = useRef(false);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  const refresh = useCallback(async () => {
    const [catalog, existing] = await Promise.all([
      eggsApi.preview(repositoryId),
      eggsApi.repositoryEggs(repositoryId),
    ]);
    setPreview(catalog);
    setDefinitions(existing);
  }, [repositoryId]);
  const load = useCallback(async () => {
    if (busy || !enabled) return;
    setBusy(true);
    setError("");
    setNotice("");
    setImported([]);
    setSelected([]);
    try {
      await refresh();
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, [busy, enabled, refresh]);
  useEffect(() => {
    if (autoLoad && enabled && !loaded.current) {
      loaded.current = true;
      void load();
    }
  }, [autoLoad, enabled, load]);
  const sync = async (paths: string[]) => {
    if (busy || !paths.length || !canImport || !preview) return;
    setBusy(true);
    setError("");
    setNotice("");
    let changed = false;
    try {
      const result = await eggsApi.sync(
        repositoryId,
        paths,
        preview.digest,
        enableNew && canEnable,
      );
      changed = true;
      setPreview(null);
      setSelected([]);
      setNotice(
        t("eggs.syncResult", {
          imported: result.imported,
          skipped: result.skipped,
        }),
      );
      onImported?.();
      const existing = await eggsApi.repositoryEggs(repositoryId);
      setDefinitions(existing);
      const identities = preview.entries.filter((entry) =>
        paths.includes(entry.path),
      );
      const targets = existing.filter((egg) =>
        identities.some(
          (entry) => entry.key === egg.key && entry.version === egg.version,
        ),
      );
      setImported(targets);
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      if (changed) {
        try {
          await refresh();
        } catch (reason) {
          setError(getApiErrorMessage(reason));
        }
      }
      setBusy(false);
    }
  };
  const entries = latestMarketplaceEntries(preview?.entries ?? []).filter(
    (entry) => {
      const state = eggMarketplaceState(entry, definitions);
      return (
        (!eggKey || entry.key === eggKey) &&
        (!currentVersion || isNewerEggVersion(entry.version, currentVersion)) &&
        `${entry.name ?? entry.manifest?.name ?? entry.key} ${entry.key}`
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase()) &&
        (filter === "all" ||
          (filter === "added" && state.added) ||
          (filter === "notAdded" && !state.added) ||
          (filter === "updates" && state.updateAvailable))
      );
    },
  );
  return (
    <section className="space-y-5 rounded-2xl border border-primary/30 bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {t(
              eggKey
                ? "eggs.catalogFlow.updateTitle"
                : "eggs.marketplace.title",
            )}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("eggs.marketplace.help")}
          </p>
        </div>
        <button
          type="button"
          disabled={busy || !enabled}
          onClick={() => void load()}
          className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40"
        >
          {t(busy ? "common.loading" : "eggs.loadCatalog")}
        </button>
      </div>
      {!enabled && <p>{t("eggs.enableRepositoryFirst")}</p>}
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-emerald-300">
          {notice}
        </p>
      )}
      {imported.length > 0 && (
        <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <p className="font-semibold">{t("eggs.marketplace.importedHelp")}</p>
          {imported.map((egg) => (
            <Link
              className="block text-primary underline"
              key={egg.id}
              to={`/admin/eggs/${egg.id}`}
            >
              {egg.name} · v{egg.version} — {t("eggs.catalogFlow.activate")}
            </Link>
          ))}
        </div>
      )}
      {preview?.warnings?.map((warning) => (
        <p role="status" key={warning} className="text-sm text-amber-300">
          {t(`eggs.catalogFlow.${warning}`)}
        </p>
      ))}
      {preview && (
        <>
          {canEnable && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={enableNew}
                disabled={busy}
                onChange={(event) => setEnableNew(event.target.checked)}
              />
              {t("eggs.enableOnImport")}
            </label>
          )}
          <div className="flex flex-wrap gap-3">
            <label className="min-w-40 flex-1">
              <span className="sr-only">{t("common.search")}</span>
              <input
                className="w-full rounded-xl border border-border-subtle bg-background p-3"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelected([]);
                }}
                maxLength={100}
                placeholder={t("common.search")}
              />
            </label>
            <label>
              <span className="sr-only">{t("eggs.marketplace.filter")}</span>
              <select
                className="rounded-xl border border-border-subtle bg-background p-3"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value as MarketplaceFilter);
                  setSelected([]);
                }}
              >
                {(["all", "added", "notAdded", "updates"] as const).map(
                  (value) => (
                    <option key={value} value={value}>
                      {t(`eggs.marketplace.filters.${value}`)}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {entries.map((entry) => (
              <EggMarketplaceCard
                key={entry.path}
                entry={entry}
                definitions={definitions}
                busy={busy}
                canImport={canImport}
                selected={selected.includes(entry.path)}
                onSelect={(checked) =>
                  setSelected((current) =>
                    checked
                      ? [...current, entry.path]
                      : current.filter((path) => path !== entry.path),
                  )
                }
                onAdd={() => void sync([entry.path])}
                commit={preview.commit}
                currentVersion={currentVersion}
                onUpdate={
                  onUpdateRequest
                    ? () =>
                        onUpdateRequest(
                          entry.key,
                          eggMarketplaceState(entry, definitions).latest!
                            .version,
                        )
                    : undefined
                }
              />
            ))}
          </div>
          {!entries.length && <p role="status">{t("eggs.empty")}</p>}
          {canImport && selected.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void sync(selected)}
              className="rounded-xl bg-primary px-5 py-3 text-white disabled:opacity-40"
            >
              {t("eggs.importSelected")} ({selected.length})
            </button>
          )}
        </>
      )}
    </section>
  );
};
