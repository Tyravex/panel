import { locationsApi } from "@/features/locations/api/locationsApi";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import type {
  CreateLocationRequest,
  LocationRecord,
  RegionRecord,
} from "@shared/types";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { emptyForm, getApiError, type LocationForm } from "../lib/locationForm";

export function useLocationsManagement(
  permissions: readonly string[] | undefined,
  loadRegions: (signal?: AbortSignal) => Promise<RegionRecord[]>,
) {
  const { t } = useTranslation();
  const canReadRegions = !!permissions?.includes("region:manage");

  const label = (key: string, fallback: string) =>
    t(`adminLocations.${key}`, { defaultValue: fallback });

  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<LocationForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [locationToDelete, setLocationToDelete] =
    useState<LocationRecord | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialForm, setInitialForm] = useState<LocationForm>(emptyForm);
  const unsaved = useUnsavedChanges(
    showForm && JSON.stringify(form) !== JSON.stringify(initialForm),
  );
  const beginForm = (value: LocationForm) => {
    setForm(value);
    setInitialForm(value);
  };

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);

      try {
        const [locationResult, regionResult] = await Promise.all([
          locationsApi.list(controller.signal),
          canReadRegions ? loadRegions(controller.signal) : Promise.resolve([]),
        ]);

        if (!controller.signal.aborted) {
          setLocations(locationResult);
          setRegions(regionResult);
          setError("");
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            getApiError(reason) ??
              label("unexpectedError", "Nie udało się pobrać lokalizacji."),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
    // Refresh is triggered explicitly after mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, canReadRegions, loadRegions]);

  const startCreate = () => {
    beginForm({
      ...emptyForm,
      regionId: regions.length === 1 ? regions[0].id : "",
    });
    setEditingId(null);
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const startEdit = (location: LocationRecord) => {
    beginForm({
      name: location.name,
      code: location.code,
      continent: location.continent,
      country: location.country,
      state: location.state ?? "",
      city: location.city ?? "",
      regionId: location.regionId,
    });
    setEditingId(location.id);
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const saveLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = form.name.trim();
    const code = form.code.trim();
    const continent = form.continent.trim();
    const country = form.country.trim();
    const state = form.state.trim();
    const city = form.city.trim();
    const regionId = form.regionId.trim();

    if (!name || name.length > 100) {
      setError(label("invalidName", "Nazwa musi mieć od 1 do 100 znaków."));
      return;
    }

    if (
      code.length < 2 ||
      code.length > 50 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code)
    ) {
      setError(
        label(
          "invalidCode",
          "Kod musi mieć 2–50 znaków: małe litery, cyfry i myślniki.",
        ),
      );
      return;
    }

    if (
      continent.length < 2 ||
      continent.length > 100 ||
      country.length < 2 ||
      country.length > 100
    ) {
      setError(
        label(
          "invalidGeography",
          "Kontynent i kraj muszą mieć od 2 do 100 znaków.",
        ),
      );
      return;
    }

    if ((state && state.length > 100) || (city && city.length > 100)) {
      setError(
        label(
          "invalidOptional",
          "Województwo/stan i miasto mogą mieć maksymalnie 100 znaków.",
        ),
      );
      return;
    }

    if (
      !regionId ||
      (canReadRegions
        ? !regions.some((region) => region.id === regionId)
        : regionId !==
          locations.find((location) => location.id === editingId)?.regionId)
    ) {
      setError(label("invalidRegion", "Wybierz istniejący region."));
      return;
    }

    const payload: CreateLocationRequest = {
      name,
      code,
      continent,
      country,
      state: state || null,
      city: city || null,
      regionId,
    };

    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (editingId) {
        await locationsApi.update(editingId, payload);
      } else {
        await locationsApi.create(payload);
      }

      setNotice(
        editingId
          ? label("updated", "Lokalizacja została zaktualizowana.")
          : label("created", "Lokalizacja została utworzona."),
      );
      cancelForm();
      refresh();
    } catch (reason) {
      setError(
        getApiError(reason) ??
          label("unexpectedError", "Nie udało się wykonać operacji."),
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteLocation = (location: LocationRecord) => {
    setError("");
    setNotice("");
    setLocationToDelete(location);
  };

  const confirmDeleteLocation = async () => {
    if (!locationToDelete || busy) return;

    const location = locationToDelete;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await locationsApi.remove(location.id);
      setLocationToDelete(null);
      setNotice(label("deleted", "Lokalizacja została usunięta."));
      refresh();
    } catch (reason) {
      setError(
        getApiError(reason) ??
          label("unexpectedError", "Nie udało się usunąć lokalizacji."),
      );
    } finally {
      setBusy(false);
    }
  };

  const regionName = (regionId: string) =>
    regions.find((region) => region.id === regionId)?.name ??
    label("unknownRegion", "Nieznany region");

  const inputClass =
    "w-full rounded-xl border border-border-subtle bg-transparent px-4 py-3";

  return {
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
  };
}
