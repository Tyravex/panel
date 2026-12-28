import { locationsApi } from "@/features/locations/api/locationsApi";
import {
  nodesApi,
  type NodeRecord,
  type UpdateNodeRequest,
} from "@/features/nodes/api/nodesApi";
import { regionsApi } from "@/features/regions/api/regionsApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { LocationRecord, RegionRecord } from "@shared/types";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { NodeTab, tabs } from "../config/nodeDetailsTabs";

/** Owns requests and form transitions; the route component only composes this feature. */
export function useNodeDetails() {
  const permissions = useAuthStore((state) => state.user?.permissions);
  const canManage = !!permissions?.includes("node:manage");
  const canReadRegions = !!permissions?.includes("region:manage");
  const canReadLocations = !!permissions?.includes("location:manage");
  const canAssignLocation = canReadRegions && canReadLocations;
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation();

  const [refreshKey, setRefreshKey] = useState(0);
  const [node, setNode] = useScopedState<NodeRecord | null>(
    [id, refreshKey, canReadRegions, canReadLocations],
    null,
  );
  const [regions, setRegions] = useScopedState<RegionRecord[]>(
    [id, refreshKey, canReadRegions, canReadLocations],
    [],
  );
  const [locations, setLocations] = useScopedState<LocationRecord[]>(
    [id, refreshKey, canReadRegions, canReadLocations],
    [],
  );
  const [loading, setLoading] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    !!id,
  );
  const [busy, setBusy] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    false,
  );
  const [error, setError] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    id ? "" : t("adminNodes.details.missingId"),
  );
  const [success, setSuccess] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    "",
  );
  const requestedTab = searchParams.get("tab");
  const tab: NodeTab = tabs.includes(requestedTab as NodeTab)
    ? (requestedTab as NodeTab)
    : "overview";

  const [name, setName] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    "",
  );
  const [regionId, setRegionId] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    "",
  );
  const [locationId, setLocationId] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    "",
  );
  const [manualAllocation, setManualAllocation] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    true,
  );
  const [automaticAllocation, setAutomaticAllocation] = useScopedState(
    [id, refreshKey, canReadRegions, canReadLocations],
    false,
  );
  const unsaved = useUnsavedChanges(
    canManage &&
      !loading &&
      !!node &&
      (name !== node.name ||
        regionId !== (node.regionId ?? "") ||
        locationId !== (node.locationId ?? "") ||
        manualAllocation !== node.manualAllocationEnabled ||
        automaticAllocation !== node.automaticAllocationEnabled),
  );

  const applyNode = useCallback(
    (record: NodeRecord) => {
      setNode(record);
      setName(record.name);
      setRegionId(record.regionId ?? "");
      setLocationId(record.locationId ?? "");
      setManualAllocation(record.manualAllocationEnabled);
      setAutomaticAllocation(record.automaticAllocationEnabled);
    },
    [
      setAutomaticAllocation,
      setLocationId,
      setManualAllocation,
      setName,
      setNode,
      setRegionId,
    ],
  );

  const changeTab = (next: NodeTab) =>
    unsaved.requestAction(() => {
      if (node) applyNode(node);
      const params = new URLSearchParams(searchParams);
      params.set("tab", next);
      setSearchParams(params);
      setError("");
      setSuccess("");
    });

  const availableLocations = useMemo(
    () => locations.filter((location) => location.regionId === regionId),
    [locations, regionId],
  );

  useEffect(() => {
    if (!id) {
      return;
    }

    const controller = new AbortController();

    const load = async () => {
      try {
        const [nodeRecord, regionRecords, locationRecords] = await Promise.all([
          nodesApi.getById(id, controller.signal),
          canReadRegions
            ? regionsApi.list(controller.signal)
            : Promise.resolve([]),
          canReadLocations
            ? locationsApi.list(controller.signal)
            : Promise.resolve([]),
        ]);

        if (controller.signal.aborted) return;

        applyNode(nodeRecord);
        setRegions(regionRecords);
        setLocations(locationRecords);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setNode(null);
          setError(getApiErrorMessage(reason, t("adminNodes.unexpectedError")));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();

    return () => controller.abort();
  }, [
    id,
    refreshKey,
    applyNode,
    canReadRegions,
    canReadLocations,
    t,
    setRegions,
    setLocations,
    setNode,
    setError,
    setLoading,
  ]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canManage || !id || !node || busy) return;

    const normalizedName = name.trim();

    if (!normalizedName || normalizedName.length > 100) {
      setError(t("adminNodes.details.invalidName"));
      setSuccess("");
      return;
    }

    if (!manualAllocation && !automaticAllocation) {
      setError(t("adminNodes.details.invalidAllocation"));
      setSuccess("");
      return;
    }

    if (
      canAssignLocation &&
      (!regions.some((region) => region.id === regionId) ||
        !availableLocations.some((location) => location.id === locationId))
    ) {
      setError(t("adminNodes.details.invalidAssignment"));
      setSuccess("");
      return;
    }

    const payload: UpdateNodeRequest = {
      name: normalizedName,
      ...(canAssignLocation ? { regionId, locationId } : {}),
      manualAllocationEnabled: manualAllocation,
      automaticAllocationEnabled: automaticAllocation,
    };

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await nodesApi.update(id, payload);
      const updated = await nodesApi.getById(id);
      applyNode(updated);
      setSuccess(t("adminNodes.details.saved"));
    } catch (reason) {
      setError(getApiErrorMessage(reason, t("adminNodes.unexpectedError")));
    } finally {
      setBusy(false);
    }
  };

  const fieldClass =
    "w-full rounded-xl border border-border-subtle bg-surface px-4 py-3 text-text-primary disabled:opacity-50";

  return {
    permissions,
    canManage,
    canReadRegions,
    canAssignLocation,
    id,
    navigate,
    t,
    setRefreshKey,
    node,
    regions,
    locations,
    loading,
    busy,
    error,
    success,
    tab,
    name,
    setName,
    regionId,
    setRegionId,
    locationId,
    setLocationId,
    manualAllocation,
    setManualAllocation,
    automaticAllocation,
    setAutomaticAllocation,
    unsaved,
    changeTab,
    availableLocations,
    save,
    fieldClass,
    tabs,
  };
}
