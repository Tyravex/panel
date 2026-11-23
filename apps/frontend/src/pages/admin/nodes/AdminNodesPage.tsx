import { useAuthStore } from "@/app/store/auth.store";
import { locationsApi } from "@/features/locations/api/locationsApi";
import {
  nodesApi,
  type NodeCredentials,
  type NodeRecord,
} from "@/features/nodes/api/nodesApi";
import { NodeDeleteDialog } from "@/features/nodes/components/NodeDeleteDialog";
import { NodeTable } from "@/features/nodes/components/NodeTable";
import { NodeTokenDialog } from "@/features/nodes/components/NodeTokenDialog";
import { groupNodes } from "@/features/nodes/lib/nodeGrouping";
import {
  countryCodeForCountry,
  flagForCountry,
  getError,
} from "@/features/nodes/lib/nodePresentation";
import { regionsApi } from "@/features/regions/api/regionsApi";
import type { LocationRecord, RegionRecord } from "@shared/types";
import {
  ChevronDown,
  ChevronRight,
  Globe2,
  LayoutList,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Server,
  Table2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type ViewMode = "grouped" | "table";

export const AdminNodesPage = () => {
  const permissions = useAuthStore((state) => state.user?.permissions);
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
  const deleteDialogRef = useRef<HTMLDivElement | null>(null);
  const deleteInputRef = useRef<HTMLInputElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const deleteBusyRef = useRef(false);
  const deleteSucceededRef = useRef(false);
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
    if (!deleteTarget) return;

    deleteInputRef.current?.focus();

    return () => {
      if (!deleteSucceededRef.current) {
        const trigger = deleteTriggerRef.current;
        if (trigger?.isConnected && !trigger.disabled) {
          trigger.focus();
        }
      }

      deleteTriggerRef.current = null;
      deleteSucceededRef.current = false;
    };
  }, [deleteTarget]);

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
              ? regionsApi.list(controller.signal)
              : Promise.resolve([]),
            canReadLocations
              ? locationsApi.list(controller.signal)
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
  }, [refreshKey, canReadRegions, canReadLocations]);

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
    if (!window.confirm(t("adminNodes.confirmRotate", { name: node.name }))) {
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

  const openDeleteDialog = (node: NodeRecord, trigger: HTMLButtonElement) => {
    if (!canDelete || busyId !== null || deleteBusyRef.current) return;

    deleteTriggerRef.current = trigger;
    deleteSucceededRef.current = false;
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

  const handleDeleteDialogKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();

      if (!deleteBusyRef.current && busyId === null) {
        closeDeleteDialog();
      }

      return;
    }

    if (event.key !== "Tab") return;

    const dialog = deleteDialogRef.current;
    if (!dialog) return;

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), " +
          "select:not([disabled]), textarea:not([disabled]), " +
          'a[href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.getClientRects().length > 0);

    if (focusable.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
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
      deleteSucceededRef.current = true;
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

  const nodeTable = (items: NodeRecord[]) => (
    <NodeTable
      items={items}
      canManage={canManage}
      canDelete={canDelete}
      busyId={busyId}
      rotateToken={rotateToken}
      openDeleteDialog={openDeleteDialog}
    />
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Server size={28} aria-hidden="true" />
          <div>
            <h1 className="text-3xl font-bold">{t("adminNodes.title")}</h1>
            <p className="mt-1 text-text-secondary">
              {t("adminNodes.description")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={refresh}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={refreshing ? "animate-spin" : ""}
              aria-hidden="true"
            />
            {t("adminNodes.refresh")}
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/nodes/new")}
            disabled={!canManage || !canReadRegions || !canReadLocations}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus size={18} aria-hidden="true" />
            {t("adminNodes.listPage_newNode")}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: t("adminNodes.grouping.all"), value: nodes.length },
          {
            label: t("adminNodes.grouping.online"),
            value: nodes.filter((node) => node.status === "ONLINE").length,
          },
          {
            label: t("adminNodes.grouping.other"),
            value: nodes.filter((node) => node.status !== "ONLINE").length,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-border-subtle bg-surface p-4"
          >
            <p className="text-xs text-text-secondary">{stat.label}</p>
            <p className="mt-2 text-2xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-border-subtle bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {t("adminNodes.listTitle")}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              {t("adminNodes.count", { count: visibleNodes.length })}
            </p>
          </div>

          <div className="flex w-full flex-wrap gap-3 md:w-auto">
            <div className="relative min-w-0 flex-1 md:w-64 md:flex-none">
              <Search
                size={17}
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("adminNodes.listPage_search")}
                aria-label={t("adminNodes.listPage_search")}
                className="w-full rounded-xl border border-border-subtle bg-transparent py-2.5 pl-10 pr-3 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label={t("adminNodes.listPage_filterStatus")}
              className="rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-sm"
            >
              <option value="ALL">
                {t("adminNodes.listPage_allStatuses")}
              </option>
              <option value="ONLINE">{t("adminNodes.online")}</option>
              <option value="OFFLINE">{t("adminNodes.offline")}</option>
              <option value="MAINTENANCE">{t("adminNodes.maintenance")}</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setViewMode("grouped")}
              aria-pressed={viewMode === "grouped"}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                viewMode === "grouped"
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle"
              }`}
            >
              <LayoutList size={16} />
              {t("adminNodes.grouping.grouped")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-pressed={viewMode === "table"}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                viewMode === "table"
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle"
              }`}
            >
              <Table2 size={16} />
              {t("adminNodes.grouping.table")}
            </button>
          </div>

          {viewMode === "grouped" && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="rounded-lg border border-border-subtle px-3 py-2 text-xs"
              >
                {t("adminNodes.grouping.expand")}
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded-lg border border-border-subtle px-3 py-2 text-xs"
              >
                {t("adminNodes.grouping.collapse")}
              </button>
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300"
          >
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-12 text-center text-text-secondary">
            {t("adminNodes.loading")}
          </p>
        ) : visibleNodes.length === 0 ? (
          <p className="py-12 text-center text-text-secondary">
            {nodes.length === 0
              ? t("adminNodes.empty")
              : t("adminNodes.listPage_noMatches")}
          </p>
        ) : viewMode === "table" ? (
          <div className="mt-5">{nodeTable(visibleNodes)}</div>
        ) : (
          <div className="mt-5 space-y-3">
            {groups.map((group) => {
              const regionOpen = isOpen(group.key);

              return (
                <div
                  key={group.key}
                  className="overflow-hidden rounded-xl border border-border-subtle"
                >
                  <button
                    type="button"
                    onClick={() => toggle(group.key)}
                    aria-expanded={regionOpen}
                    className="flex w-full items-center gap-3 p-4 text-left hover:bg-white/5"
                  >
                    {regionOpen ? (
                      <ChevronDown size={17} />
                    ) : (
                      <ChevronRight size={17} />
                    )}
                    <Globe2 size={19} className="text-text-secondary" />
                    <span className="flex-1 font-semibold">
                      {group.region?.name ??
                        t("adminNodes.grouping.unassignedRegion")}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {group.count} {t("adminNodes.grouping.nodes")}
                    </span>
                  </button>

                  {regionOpen && (
                    <div className="space-y-3 px-3 pb-3">
                      {group.locations.map((locationGroup) => {
                        const locationOpen = isOpen(locationGroup.key);
                        const location = locationGroup.location;
                        const flag = location
                          ? flagForCountry(location.country)
                          : null;

                        return (
                          <div
                            key={locationGroup.key}
                            className="overflow-hidden rounded-xl border border-border-subtle bg-background/20"
                          >
                            <button
                              type="button"
                              onClick={() => toggle(locationGroup.key)}
                              aria-expanded={locationOpen}
                              className="flex w-full items-center gap-3 p-3 text-left hover:bg-white/5"
                            >
                              {locationOpen ? (
                                <ChevronDown size={16} />
                              ) : (
                                <ChevronRight size={16} />
                              )}
                              {flag ? (
                                <img
                                  src={`https://flagcdn.com/w40/${countryCodeForCountry(location!.country)!.toLowerCase()}.png`}
                                  alt={location?.country ?? ""}
                                  title={location?.country}
                                  width={24}
                                  height={16}
                                  className="h-4 w-6 rounded-sm object-cover"
                                />
                              ) : (
                                <MapPin
                                  size={20}
                                  className="text-text-secondary"
                                />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold">
                                  {location?.name ??
                                    t("adminNodes.grouping.unassignedLocation")}
                                </span>
                                {location && (
                                  <span className="block text-xs text-text-secondary">
                                    {[
                                      location.country ||
                                        t("adminNodes.grouping.countryUnknown"),
                                      location.city,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                )}
                              </span>
                              <span className="text-xs text-text-secondary">
                                {locationGroup.nodes.length}
                              </span>
                            </button>

                            {locationOpen && nodeTable(locationGroup.nodes)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <NodeDeleteDialog
        deleteTarget={deleteTarget}
        deleteDialogRef={deleteDialogRef}
        deleteInputRef={deleteInputRef}
        handleDeleteDialogKeyDown={handleDeleteDialogKeyDown}
        deleteConfirmation={deleteConfirmation}
        setDeleteConfirmation={setDeleteConfirmation}
        deleteError={deleteError}
        busyId={busyId}
        closeDeleteDialog={closeDeleteDialog}
        confirmDelete={confirmDelete}
      />

      {credentials && (
        <NodeTokenDialog
          credentials={credentials}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
};
