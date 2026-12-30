import { CheckCircle2, Download, Bot, Gamepad2, Package } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { EggRepositoryDefinition } from "@shared/types";
import {
  eggMarketplaceState,
  type MarketplaceEntry,
} from "./egg-marketplace-state";

export function EggMarketplaceCard({
  entry,
  definitions,
  busy,
  canImport,
  selected,
  onSelect,
  onAdd,
  commit,
  currentVersion,
  onUpdate,
}: {
  entry: MarketplaceEntry;
  definitions: EggRepositoryDefinition[];
  busy: boolean;
  canImport: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onAdd: () => void;
  commit: string | null;
  currentVersion?: string;
  onUpdate?: () => void;
}) {
  const { t } = useTranslation();
  const state = eggMarketplaceState(entry, definitions);
  const local = state.latest;
  const ready = !!local?.isEnabled;
  const Icon =
    entry.manifest?.category === "server" || /minecraft/.test(entry.key)
      ? Gamepad2
      : /discord|telegram/.test(entry.key)
        ? Bot
        : Package;
  return (
    <article
      className={`space-y-4 rounded-2xl border p-5 ${state.added ? "border-emerald-400/30 bg-emerald-400/[0.025]" : "border-border-subtle bg-surface"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-primary">
            <Icon aria-hidden="true" size={24} />
          </div>
          <div>
            <h3 className="font-semibold">
              {entry.name ?? entry.manifest?.name ?? entry.key}
            </h3>
            <p className="mt-1 text-sm text-text-secondary">
              {t("eggs.marketplace.catalogVersion", { version: entry.version })}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs ${state.added ? "bg-emerald-400/10 text-emerald-300" : "bg-white/5 text-text-secondary"}`}
        >
          {state.added && <CheckCircle2 size={14} aria-hidden="true" />}
          {t(
            state.added
              ? "eggs.marketplace.added"
              : "eggs.marketplace.notAdded",
          )}
        </span>
      </div>
      <p className="font-mono text-sm text-text-secondary">
        {currentVersion ? `${currentVersion} → ` : ""}v{entry.version}
      </p>
      {entry.manifest?.description && (
        <p className="text-sm text-text-secondary">
          {entry.manifest.description}
        </p>
      )}
      {state.latest && (
        <div className="space-y-1 text-sm">
          <p>
            {t("eggs.marketplace.localVersion", {
              version: state.latest.version,
            })}
          </p>
          <p className="text-text-secondary">
            {t("eggs.marketplace.familyServices", {
              count: state.serviceCount,
            })}
          </p>
          <p className={ready ? "text-emerald-300" : "text-amber-300"}>
            {t(
              ready
                ? "eggs.activation.assignable"
                : "eggs.activation.enableRequired",
            )}
          </p>
        </div>
      )}
      {entry.minPanelVersion && (
        <p className="text-sm text-text-secondary">
          {t("eggs.marketplace.minimumPanelVersion", {
            version: entry.minPanelVersion,
          })}
        </p>
      )}
      {entry.panelCompatibility === "DEVELOPMENT" && (
        <p className="text-xs text-text-secondary">
          {t("eggs.marketplace.developmentCompatibility")}
        </p>
      )}
      {state.updateAvailable && (
        <p className="text-sm font-medium text-amber-300">
          {t("eggs.updateAvailable", { version: entry.version })}
        </p>
      )}
      {entry.state === "INVALID" && (
        <p className="text-sm text-rose-300">{t("eggs.invalidManifest")}</p>
      )}
      {entry.state === "CONFLICT" && (
        <p className="text-sm text-rose-300">{t("eggs.status.CONFLICT")}</p>
      )}
      {entry.state === "UNSUPPORTED" && (
        <p className="text-sm text-amber-300">
          {entry.error === "EGG_PANEL_VERSION_REQUIRED"
            ? t("eggs.marketplace.panelUpdateRequired", {
                version: entry.minPanelVersion,
              })
            : t("eggs.catalogFlow.unsupported")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {local && (
          <Link
            className="rounded-lg border border-border-subtle px-4 py-2 text-sm text-primary"
            to={`/admin/eggs/${local.id}`}
          >
            {t(ready ? "eggs.details" : "eggs.marketplace.finishSetup")}
          </Link>
        )}
        {state.importable && state.updateAvailable && onUpdate && canImport && (
          <button
            type="button"
            disabled={busy}
            onClick={onUpdate}
            className="rounded-lg bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            {t("eggs.catalogFlow.update")}
          </button>
        )}
        {state.importable &&
          canImport &&
          !(state.updateAvailable && onUpdate) && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAdd()}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
              >
                <Download size={15} aria-hidden="true" />
                {t(
                  state.updateAvailable
                    ? "eggs.catalogFlow.importUpdate"
                    : "eggs.catalogFlow.add",
                )}
              </button>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected}
                  onChange={(event) => onSelect(event.target.checked)}
                />
                {t("eggs.catalogFlow.select")}
              </label>
            </>
          )}
      </div>
      <details className="text-xs text-text-secondary">
        <summary className="cursor-pointer">
          {t("eggs.catalogFlow.sourceDetails")}
        </summary>
        <p className="mt-2 break-all">{entry.path}</p>
        {entry.sha256 && <p className="break-all">SHA-256: {entry.sha256}</p>}
        {commit && <p className="break-all">Commit: {commit}</p>}
      </details>
    </article>
  );
}
