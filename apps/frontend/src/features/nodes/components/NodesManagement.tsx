import { type NodeRecord } from "@/features/nodes/api/nodesApi";
import { NodeDeleteDialog } from "@/features/nodes/components/NodeDeleteDialog";
import { NodeTable } from "@/features/nodes/components/NodeTable";
import { NodeTokenDialog } from "@/features/nodes/components/NodeTokenDialog";
import {
  countryCodeForCountry,
  flagForCountry,
} from "@/features/nodes/lib/nodePresentation";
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

import { useNodesManagement } from "../hooks/useNodesManagement";

export function NodesManagement({
  permissions,
  loadRegions,
  loadLocations,
}: {
  permissions?: readonly string[];
  loadRegions: (signal?: AbortSignal) => Promise<RegionRecord[]>;
  loadLocations: (signal?: AbortSignal) => Promise<LocationRecord[]>;
}) {
  const {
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
    deleteTarget,
    deleteInputRef,
    deleteConfirmation,
    setDeleteConfirmation,
    deleteError,
    closeDeleteDialog,
    confirmDelete,
    credentials,
    setCredentials,
  } = useNodesManagement(permissions, loadRegions, loadLocations);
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
    <>
      {" "}
      {confirmationDialog}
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
                <option value="MAINTENANCE">
                  {t("adminNodes.maintenance")}
                </option>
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
                                      t(
                                        "adminNodes.grouping.unassignedLocation",
                                      )}
                                  </span>
                                  {location && (
                                    <span className="block text-xs text-text-secondary">
                                      {[
                                        location.country ||
                                          t(
                                            "adminNodes.grouping.countryUnknown",
                                          ),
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
          deleteInputRef={deleteInputRef}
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
    </>
  );
}
