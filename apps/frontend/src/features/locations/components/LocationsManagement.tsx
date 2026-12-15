import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import type { RegionRecord } from "@shared/types";
import { MapPin, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { LocationEditor } from "./LocationEditor";

import { useLocationsManagement } from "../hooks/useLocationsManagement";

export function LocationsManagement({
  permissions,
  loadRegions,
}: {
  permissions?: readonly string[];
  loadRegions: (signal?: AbortSignal) => Promise<RegionRecord[]>;
}) {
  const {
    locationToDelete,
    label,
    t,
    confirmDeleteLocation,
    busy,
    setLocationToDelete,
    refresh,
    loading,
    unsaved,
    startCreate,
    regions,
    canReadRegions,
    error,
    notice,
    showForm,
    editingId,
    cancelForm,
    form,
    saveLocation,
    setForm,
    inputClass,
    locations,
    regionName,
    startEdit,
    deleteLocation,
  } = useLocationsManagement(permissions, loadRegions);
  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={locationToDelete !== null}
        title={label("deleteTitle", "Usuń lokalizację")}
        description={
          locationToDelete
            ? t("adminLocations.confirmDelete", {
                name: locationToDelete.name,
                defaultValue: `Czy na pewno usunąć lokalizację „${locationToDelete.name}”?`,
              })
            : ""
        }
        confirmLabel={label("delete", "Usuń")}
        onConfirm={() => void confirmDeleteLocation()}
        onCancel={() => {
          if (!busy) setLocationToDelete(null);
        }}
        busy={busy}
        destructive
      />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary">
            {label("administration", "Administracja / Infrastruktura")}
          </p>
          <h1 className="mt-2 flex items-center gap-3 text-3xl font-bold">
            <MapPin size={28} aria-hidden="true" />
            {label("title", "Lokalizacje")}
          </h1>
          <p className="mt-2 text-text-secondary">
            {label(
              "description",
              "Zarządzaj lokalizacjami infrastruktury i ich regionami.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={loading || busy}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw size={17} aria-hidden="true" />
            {label("refresh", "Odśwież")}
          </button>

          <button
            type="button"
            onClick={() => unsaved.requestAction(startCreate)}
            disabled={loading || busy || regions.length === 0}
            title={
              !canReadRegions
                ? label(
                    "regionPermissionRequired",
                    "Wymagane uprawnienie do odczytu regionów.",
                  )
                : regions.length === 0
                  ? label("noRegions", "Najpierw utwórz region.")
                  : undefined
            }
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            <Plus size={17} aria-hidden="true" />
            {label("add", "Dodaj lokalizację")}
          </button>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300"
        >
          {notice}
        </p>
      )}

      {!loading && regions.length === 0 && (
        <p className="rounded-xl border border-border-subtle bg-surface p-4 text-text-secondary">
          {canReadRegions
            ? label("noRegions", "Najpierw utwórz region.")
            : label(
                "regionPermissionRequired",
                "Wymagane uprawnienie do odczytu regionów.",
              )}
        </p>
      )}

      {showForm && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {editingId
                ? label("editTitle", "Edytuj lokalizację")
                : label("addTitle", "Nowa lokalizacja")}
            </h2>
            <button
              type="button"
              onClick={() => unsaved.requestAction(cancelForm)}
              disabled={busy}
              aria-label={label("cancel", "Anuluj")}
              className="rounded-lg p-2 hover:bg-white/5 disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <LocationEditor
            form={form}
            saveLocation={saveLocation}
            label={label}
            setForm={setForm}
            busy={busy}
            inputClass={inputClass}
            canReadRegions={canReadRegions}
            regions={regions}
            unsaved={unsaved}
            cancelForm={cancelForm}
          />
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5">
          <h2 className="text-lg font-semibold">
            {label("listTitle", "Lista lokalizacji")}
          </h2>
          <span className="text-sm text-text-secondary">
            {t("adminLocations.count", {
              count: locations.length,
              defaultValue: "Lokalizacje: {{count}}",
            })}
          </span>
        </div>

        {loading ? (
          <p className="p-6 text-text-secondary">
            {label("loading", "Ładowanie lokalizacji...")}
          </p>
        ) : locations.length === 0 ? (
          <p className="p-6 text-text-secondary">
            {label("empty", "Nie utworzono jeszcze żadnej lokalizacji.")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle text-text-secondary">
                <tr>
                  <th scope="col" className="p-4">
                    {label("name", "Nazwa")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("code", "Kod")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("region", "Region")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("continent", "Kontynent")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("country", "Kraj")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("city", "Miasto")}
                  </th>
                  <th scope="col" className="p-4">
                    {label("actions", "Akcje")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {locations.map((location) => (
                  <tr
                    key={location.id}
                    className="border-b border-border-subtle last:border-0"
                  >
                    <td className="p-4 font-semibold">{location.name}</td>
                    <td className="p-4 font-mono text-xs">{location.code}</td>
                    <td className="p-4">{regionName(location.regionId)}</td>
                    <td className="p-4">{location.continent}</td>
                    <td className="p-4">{location.country}</td>
                    <td className="p-4">{location.city ?? "—"}</td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            unsaved.requestAction(() => startEdit(location))
                          }
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 hover:bg-white/5 disabled:opacity-50"
                        >
                          <Pencil size={15} aria-hidden="true" />
                          {label("edit", "Edytuj")}
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteLocation(location)}
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          {label("delete", "Usuń")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
