import { Search, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SERVICE_LIBRARY_OWNERSHIP,
  SERVICE_LIBRARY_SORTS,
  SERVICE_LIBRARY_STATUSES,
  type ServiceOrganizationData,
} from "@shared/types";
export function ServiceLibraryToolbar({
  search,
  onSearch,
  preferences,
  onPreferences,
  organizing,
  onOrganize,
  onNewGroup,
  busy,
  available,
  canCreate,
  undo,
}: {
  search: string;
  onSearch(value: string): void;
  preferences: ServiceOrganizationData["preferences"];
  onPreferences(value: ServiceOrganizationData["preferences"]): void;
  organizing: boolean;
  onOrganize(): void;
  onNewGroup(): void;
  busy: boolean;
  available: boolean;
  canCreate: boolean;
  undo?: () => void;
}) {
  const { t } = useTranslation();
  const input =
    "rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm disabled:opacity-40";
  return (
    <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface/40 p-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">{t("dashboard.organization.search")}</span>
          <Search
            size={16}
            aria-hidden="true"
            className="absolute left-3 top-2.5 text-text-secondary"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={t("dashboard.organization.search")}
            className={`${input} w-full pl-9`}
          />
        </label>
        <select
          aria-label={t("dashboard.organization.sortLabel")}
          disabled={busy || !available}
          value={preferences.sort}
          onChange={(event) =>
            onPreferences({
              ...preferences,
              sort: event.target.value as typeof preferences.sort,
            })
          }
          className={input}
        >
          {SERVICE_LIBRARY_SORTS.map((value) => (
            <option key={value} value={value}>
              {t(`dashboard.organization.sort.${value}`)}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy || !available}
          aria-pressed={organizing}
          onClick={onOrganize}
          className={`${input} ${organizing ? "border-primary text-primary" : ""}`}
        >
          {t(`dashboard.organization.${organizing ? "done" : "organize"}`)}
        </button>
        <button
          type="button"
          disabled={busy || !available || !canCreate}
          onClick={onNewGroup}
          className="rounded-xl bg-primary px-3 py-2 text-sm text-white disabled:opacity-40"
        >
          {t("dashboard.organization.newGroup")}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-text-secondary">
          {t("dashboard.organization.statusLabel")}
          <select
            disabled={busy || !available}
            value={preferences.status}
            onChange={(event) =>
              onPreferences({
                ...preferences,
                status: event.target.value as typeof preferences.status,
              })
            }
            className={input}
          >
            {SERVICE_LIBRARY_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`dashboard.organization.status.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label={t("dashboard.organization.ownershipLabel")}
          disabled={busy || !available}
          value={preferences.ownership}
          onChange={(event) =>
            onPreferences({
              ...preferences,
              ownership: event.target.value as typeof preferences.ownership,
            })
          }
          className={input}
        >
          {SERVICE_LIBRARY_OWNERSHIP.map((value) => (
            <option key={value} value={value}>
              {t(`dashboard.organization.ownership.${value}`)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={preferences.favoritesOnly}
            disabled={busy || !available}
            onChange={(event) =>
              onPreferences({
                ...preferences,
                favoritesOnly: event.target.checked,
              })
            }
          />
          {t("dashboard.organization.favorites")}
        </label>
        {undo && (
          <button
            type="button"
            disabled={busy}
            onClick={undo}
            className="ml-auto inline-flex items-center gap-2 text-sm text-primary disabled:opacity-40"
          >
            <Undo2 size={15} />
            {t("dashboard.organization.undo")}
          </button>
        )}
      </div>
      {organizing && (
        <p className="text-xs text-text-secondary">
          {t("dashboard.organization.organizeHelp")}
        </p>
      )}
    </div>
  );
}
