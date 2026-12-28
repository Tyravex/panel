import { regionsApi } from "@/features/regions/api/regionsApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import type { RegionRecord } from "@shared/types";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { RegionForm, emptyForm } from "../config/regionForm";

/** Owns requests and form transitions; the route component only composes this feature. */
export function useRegionsManagement() {
  const { t } = useTranslation();

  const label = (key: string, fallback: string) =>
    t(`adminRegions.${key}`, { defaultValue: fallback });

  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<RegionForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [regionToDelete, setRegionToDelete] = useState<RegionRecord | null>(
    null,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialForm, setInitialForm] = useState<RegionForm>(emptyForm);
  const unsaved = useUnsavedChanges(
    showForm && JSON.stringify(form) !== JSON.stringify(initialForm),
  );
  const beginForm = (value: RegionForm) => {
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
        const result = await regionsApi.list(controller.signal);

        if (!controller.signal.aborted) {
          setRegions(result);
          setError("");
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            getApiErrorMessage(
              reason,
              label("unexpectedError", "Nie udało się pobrać regionów."),
            ),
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
    // A refresh is triggered explicitly after mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const startCreate = () => {
    beginForm(emptyForm);
    setEditingId(null);
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const startEdit = (region: RegionRecord) => {
    beginForm({
      name: region.name,
      code: region.code,
      description: region.description ?? "",
    });
    setEditingId(region.id);
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const saveRegion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = form.name.trim();
    const code = form.code.trim();
    const description = form.description.trim();

    if (!name || name.length > 100) {
      setError(label("invalidName", "Nazwa musi mieć od 1 do 100 znaków."));
      return;
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || code.length > 50) {
      setError(
        label(
          "invalidCode",
          "Kod musi mieć 2–50 znaków: małe litery, cyfry i myślniki.",
        ),
      );
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (editingId) {
        await regionsApi.update(editingId, {
          name,
          code,
          description: description || null,
        });
      } else {
        await regionsApi.create({
          name,
          code,
          ...(description ? { description } : {}),
        });
      }

      setNotice(
        editingId
          ? label("updated", "Region został zaktualizowany.")
          : label("created", "Region został utworzony."),
      );
      cancelForm();
      refresh();
    } catch (reason) {
      setError(
        getApiErrorMessage(
          reason,
          label("unexpectedError", "Wystąpił nieoczekiwany błąd."),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteRegion = (region: RegionRecord) => {
    if (region._count.locations > 0 || region._count.nodes > 0) {
      setError(
        label(
          "deleteBlocked",
          "Nie można usunąć regionu z przypisanymi lokalizacjami lub węzłami.",
        ),
      );
      return;
    }

    setError("");
    setNotice("");
    setRegionToDelete(region);
  };

  const confirmDeleteRegion = async () => {
    if (!regionToDelete || busy) return;

    const region = regionToDelete;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await regionsApi.remove(region.id);
      setRegionToDelete(null);
      setNotice(label("deleted", "Region został usunięty."));
      refresh();
    } catch (reason) {
      setError(
        getApiErrorMessage(
          reason,
          label("unexpectedError", "Wystąpił nieoczekiwany błąd."),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    t,
    label,
    regions,
    loading,
    busy,
    error,
    notice,
    form,
    setForm,
    editingId,
    showForm,
    regionToDelete,
    setRegionToDelete,
    unsaved,
    refresh,
    startCreate,
    startEdit,
    cancelForm,
    saveRegion,
    deleteRegion,
    confirmDeleteRegion,
  };
}
