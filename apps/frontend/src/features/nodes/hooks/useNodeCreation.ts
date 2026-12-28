import { locationsApi } from "@/features/locations/api/locationsApi";
import { nodesApi, type NodeCredentials } from "@/features/nodes/api/nodesApi";
import { regionsApi } from "@/features/regions/api/regionsApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import type { LocationRecord, RegionRecord } from "@shared/types";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

/** Owns requests and form transitions; the route component only composes this feature. */
export function useNodeCreation() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [regionId, setRegionId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<NodeCredentials | null>(null);

  const [manualAllocation, setManualAllocation] = useState(true);
  const [automaticAllocation, setAutomaticAllocation] = useState(false);
  const unsaved = useUnsavedChanges(
    !credentials &&
      (name !== "" ||
        regionId !== "" ||
        locationId !== "" ||
        !manualAllocation ||
        automaticAllocation),
  );

  const availableLocations = useMemo(
    () => locations.filter((location) => location.regionId === regionId),
    [locations, regionId],
  );

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const [regionRecords, locationRecords] = await Promise.all([
          regionsApi.list(controller.signal),
          locationsApi.list(controller.signal),
        ]);

        if (!controller.signal.aborted) {
          setRegions(regionRecords);
          setLocations(locationRecords);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(getApiErrorMessage(reason, "Unexpected error"));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();
    return () => controller.abort();
  }, []);

  const createNode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const normalizedName = name.trim();

    if (!normalizedName || normalizedName.length > 100) {
      setError(t("adminNodes.invalidName"));
      return;
    }

    if (
      !regions.some((region) => region.id === regionId) ||
      !availableLocations.some((location) => location.id === locationId)
    ) {
      setError(t("adminNodes.createPage_invalidAssignment"));
      return;
    }

    setBusy(true);
    setError("");

    try {
      const result = await nodesApi.create(normalizedName, {
        regionId,
        locationId,
        manualAllocationEnabled: manualAllocation,
        automaticAllocationEnabled: automaticAllocation,
      });
      setCredentials(result);
      unsaved.markSaved();
    } catch (reason) {
      setError(getApiErrorMessage(reason, "Unexpected error"));
    } finally {
      setBusy(false);
    }
  };

  const selectClasses =
    "flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-left text-text-primary disabled:opacity-50";

  const optionsClasses =
    "z-50 max-h-64 w-[var(--button-width)] overflow-y-auto rounded-xl border border-border-subtle bg-[#17243a] p-1 text-white shadow-2xl [--anchor-gap:4px] focus:outline-none";

  const optionClasses =
    "cursor-pointer rounded-lg px-3 py-2 text-sm data-[focus]:bg-white/15 data-[selected]:bg-primary/20";

  return {
    t,
    navigate,
    name,
    setName,
    regionId,
    setRegionId,
    locationId,
    setLocationId,
    regions,
    loading,
    busy,
    error,
    credentials,
    manualAllocation,
    setManualAllocation,
    automaticAllocation,
    setAutomaticAllocation,
    availableLocations,
    createNode,
    selectClasses,
    optionsClasses,
    optionClasses,
  };
}
