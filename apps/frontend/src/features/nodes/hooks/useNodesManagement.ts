import {
  nodesApi,
  type NodeCredentials,
  type NodeRecord,
} from "@/features/nodes/api/nodesApi";
import { groupNodes } from "@/features/nodes/lib/nodeGrouping";
import { getError } from "@/features/nodes/lib/nodePresentation";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import type { LocationRecord, RegionRecord } from "@shared/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type ViewMode = "grouped" | "table";

export function useNodesManagement(
  permissions: readonly string[] | undefined,
  loadRegions: (signal?: AbortSignal) => Promise<RegionRecord[]>,
  loadLocations: (signal?: AbortSignal) => Promise<LocationRecord[]>,
) {
  const { confirm, confirmationDialog } = useConfirmation();

  const canManage = !!permissions?.includes("node:manage");
  const canDelete = !!permissions?.includes("node:delete");
  const canReadRegions = !!permissions?.includes("region:manage");
  const canReadLocations = !!permissions?.includes("location:manage");
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = i18n.resolvedLanguage ?? i18n.language ?? "en";

  const [nodes, setNodes] = useState<NodeRecord[]>([]);
  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<NodeCredentials | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NodeRecord | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const deleteInputRef = useRef<HTMLInputElement | null>(null);
  const deleteBusyRef = useRef(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>(
    canReadRegions && canReadLocations ? "grouped" : "table",
  );

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let inFlight = false;

    const load = async (silent: boolean) => {
      if (inFlight) return;
      inFlight = true;

      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const [nodeRecords, regionRecords, locationRecords] = await Promise.all(
          [
            nodesApi.list(controller.signal),
            canReadRegions
              ? loadRegions(controller.signal)
              : Promise.resolve([]),
            canReadLocations
              ? loadLocations(controller.signal)
              : Promise.resolve([]),
          ],
        );

        if (!active || controller.signal.aborted) return;

        setNodes(nodeRecords);
        setRegions(regionRecords);
        setLocations(locationRecords);
        setError("");
      } catch (reason) {
        if (!active || controller.signal.aborted) return;
        setError(getError(reason));
      } finally {
        inFlight = false;
        if (active && !controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load(false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load(true);
      }
    }, 15000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void load(true);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    refreshKey,
    canReadRegions,
    canReadLocations,
    loadRegions,
    loadLocations,
  ]);

  const regionById = useMemo(
    () => new Map(regions.map((region) => [region.id, region])),
    [regions],
  );

  const locationById = useMemo(
    () => new Map(locations.map((location) => [location.id, location])),
    [locations],
  );

  const visibleNodes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    return nodes.filter((node) => {
      const region = node.regionId ? regionById.get(node.regionId) : undefined;
      const location = node.locationId
        ? locationById.get(node.locationId)
        : undefined;

      const searchText = [
        node.name,
        region?.name,
        region?.code,
        location?.name,
        location?.code,
        location?.country,
        location?.city,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();

      const matchesQuery =
        !normalizedQuery || searchText.includes(normalizedQuery);

      const matchesStatus =
        statusFilter === "ALL" || node.status === statusFilter;

      return matchesQuery && matchesStatus;
    });
  }, [nodes, query, statusFilter, regionById, locationById]);

  const groups = useMemo(
    () => groupNodes(visibleNodes, regionById, locationById, t, locale),
    [visibleNodes, regionById, locationById, t, locale],
  );

  const isFiltering = query.trim().length > 0 || statusFilter !== "ALL";

  // Automatically expand newly discovered regions and locations.
  // Preserve manual collapse/expand choices during polling.
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(
    () => new Set<string>(),
  );

  const isOpen = (key: string): boolean =>
    isFiltering || !collapsedKeys.has(key);

  const toggle = (key: string) => {
    setCollapsedKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => {
    setCollapsedKeys(new Set());
  };

  const collapseAll = () => {
    const keys = groups.flatMap((group) => [
      group.key,
      ...group.locations.map((location) => location.key),
    ]);
    setCollapsedKeys(new Set(keys));
  };

  const rotateToken = async (node: NodeRecord) => {
    if (!canManage) return;
    if (!(await confirm(t("adminNodes.confirmRotate", { name: node.name })))) {
      return;
    }

    setBusyId(node.id);
    setError("");

    try {
      const result = await nodesApi.rotateToken(node.id);
      setCredentials(result);
      refresh();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteDialog = (node: NodeRecord) => {
    if (!canDelete || busyId !== null || deleteBusyRef.current) return;

    setDeleteTarget(node);
    setDeleteConfirmation("");
    setDeleteError("");
  };

  const closeDeleteDialog = () => {
    if (busyId !== null || deleteBusyRef.current) return;

    setDeleteTarget(null);
    setDeleteConfirmation("");
    setDeleteError("");
  };

  const confirmDelete = async () => {
    const node = deleteTarget;

    if (
      !canDelete ||
      !node ||
      busyId !== null ||
      deleteBusyRef.current ||
      deleteConfirmation !== node.name
    ) {
      return;
    }

    deleteBusyRef.current = true;
    setBusyId(node.id);
    setDeleteError("");
    setError("");

    try {
      await nodesApi.delete(node.id);
      setDeleteTarget(null);
      setDeleteConfirmation("");
      refresh();
    } catch (reason) {
      const status =
        typeof reason === "object" && reason !== null && "response" in reason
          ? (reason as { response?: { status?: number } }).response?.status
          : undefined;

      if (status === 409) {
        setDeleteError(t("adminNodes.deleteConflict"));
      } else if (status === 404) {
        setDeleteError(t("adminNodes.deleteNotFound"));
        refresh();
      } else {
        setDeleteError(getError(reason));
      }
    } finally {
      deleteBusyRef.current = false;
      setBusyId(null);
    }
  };

  return {
    canManage,
    canDelete,
    busyId,
    rotateToken,
    openDeleteDialog,
    confirmationDialog,
    t,
    refresh,
    loading,
    refreshing,
    navigate,
    canReadRegions,
    canReadLocations,
    nodes,
    visibleNodes,
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    setViewMode,
    viewMode,
    expandAll,
    collapseAll,
    error,
    groups,
    isOpen,
    toggle,
    locations,
    deleteTarget,
    deleteInputRef,
    deleteConfirmation,
    setDeleteConfirmation,
    deleteError,
    closeDeleteDialog,
    confirmDelete,
    credentials,
    setCredentials,
  };
}
