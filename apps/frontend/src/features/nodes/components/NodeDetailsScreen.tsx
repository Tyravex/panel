import { NodeDomainNetwork } from "@/features/admin-network/components/NodeDomainNetwork";
import { NodeAgent } from "@/features/nodes/agent/NodeAgent";
import { NodeServices } from "@/features/nodes/services/NodeServices";
import { ArrowLeft, RefreshCw, Save, Server } from "lucide-react";
import { useNodeDetails } from "../hooks/useNodeDetails";
export function NodeDetailsScreen() {
  const {
    permissions,
    canManage,
    canReadRegions,
    canAssignLocation,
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
  } = useNodeDetails();
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-4">
        <button
          type="button"
          onClick={() => navigate("/admin/nodes")}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("adminNodes.details.back")}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Server size={28} aria-hidden="true" />
            <div>
              <h1 className="text-3xl font-bold">
                {node?.name ?? t("adminNodes.details.title")}
              </h1>
              <p className="mt-1 text-sm text-text-secondary">
                {node?.id ?? ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              unsaved.requestAction(() => setRefreshKey((value) => value + 1))
            }
            disabled={loading || busy}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            <RefreshCw size={17} aria-hidden="true" />
            {t("adminNodes.details.refresh")}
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

      {success && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300"
        >
          {success}
        </p>
      )}

      {loading ? (
        <p className="py-12 text-center text-text-secondary">
          {t("adminNodes.details.loading")}
        </p>
      ) : node ? (
        <>
          <nav
            aria-label={t("adminNodes.details.title")}
            className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
          >
            {tabs.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => changeTab(item)}
                aria-current={tab === item ? "page" : undefined}
                className={
                  tab === item
                    ? "rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                    : "rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm text-text-secondary"
                }
              >
                {t(`adminNodes.tabs.${item}`)}
              </button>
            ))}
          </nav>

          {tab === "overview" ? (
            <section className="rounded-2xl border border-border-subtle bg-surface p-6">
              <h2 className="text-xl font-semibold">
                {t("adminNodes.tabs.overview")}
              </h2>

              <dl className="mt-5 grid gap-5 md:grid-cols-2">
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.name")}
                  </dt>
                  <dd className="mt-1 font-medium">{node.name}</dd>
                </div>
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.status")}
                  </dt>
                  <dd className="mt-1 font-medium">
                    {t(`appearance.overview.nodeStatus.${node.status}`)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.region")}
                  </dt>
                  <dd className="mt-1 font-medium">
                    {regions.find((region) => region.id === node.regionId)
                      ?.name ??
                      node.regionId ??
                      t("adminNodes.details.unassigned")}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.location")}
                  </dt>
                  <dd className="mt-1 font-medium">
                    {locations.find(
                      (location) => location.id === node.locationId,
                    )?.name ??
                      node.locationId ??
                      t("adminNodes.details.unassigned")}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.manual")}
                  </dt>
                  <dd className="mt-1 font-medium">
                    {node.manualAllocationEnabled ? "ON" : "OFF"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-text-secondary">
                    {t("adminNodes.details.automatic")}
                  </dt>
                  <dd className="mt-1 font-medium">
                    {node.automaticAllocationEnabled ? "ON" : "OFF"}
                  </dd>
                </div>
              </dl>
            </section>
          ) : tab === "settings" ? (
            <form onSubmit={(event) => void save(event)} className="space-y-6">
              <fieldset disabled={!canManage} className="space-y-6">
                <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                  <h2 className="mb-5 text-xl font-semibold">
                    {t("adminNodes.tabs.settings")}
                  </h2>

                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="md:col-span-2">
                      <label
                        htmlFor="node-settings-name"
                        className="mb-2 block text-sm font-medium"
                      >
                        {t("adminNodes.details.name")}
                      </label>
                      <input
                        id="node-settings-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={100}
                        required
                        disabled={busy}
                        className={fieldClass}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="node-settings-region"
                        className="mb-2 block text-sm font-medium"
                      >
                        {t("adminNodes.details.region")}
                      </label>
                      <select
                        id="node-settings-region"
                        value={regionId}
                        onChange={(event) => {
                          setRegionId(event.target.value);
                          setLocationId("");
                        }}
                        disabled={busy || !canAssignLocation}
                        required
                        className={fieldClass}
                      >
                        <option value="" disabled>
                          {t("adminNodes.details.selectRegion")}
                        </option>
                        {!canReadRegions && regionId && (
                          <option value={regionId}>{regionId}</option>
                        )}
                        {regions.map((region) => (
                          <option key={region.id} value={region.id}>
                            {region.name} ({region.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="node-settings-location"
                        className="mb-2 block text-sm font-medium"
                      >
                        {t("adminNodes.details.location")}
                      </label>
                      <select
                        id="node-settings-location"
                        value={locationId}
                        onChange={(event) => setLocationId(event.target.value)}
                        disabled={busy || !regionId || !canAssignLocation}
                        required
                        className={fieldClass}
                      >
                        <option value="" disabled>
                          {t("adminNodes.details.selectLocation")}
                        </option>
                        {!canAssignLocation && locationId && (
                          <option value={locationId}>{locationId}</option>
                        )}
                        {availableLocations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name} ({location.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                  <h2 className="text-xl font-semibold">
                    {t("adminNodes.details.allocation")}
                  </h2>

                  <div className="mt-5 space-y-4">
                    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle p-4">
                      <span>
                        <span className="block font-medium">
                          {t("adminNodes.details.manual")}
                        </span>
                        <span className="mt-1 block text-sm text-text-secondary">
                          {t("adminNodes.details.manualDescription")}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={manualAllocation}
                        disabled={busy}
                        onChange={(event) => {
                          if (!event.target.checked && !automaticAllocation)
                            return;
                          setManualAllocation(event.target.checked);
                        }}
                        className="h-5 w-5 accent-primary"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle p-4">
                      <span>
                        <span className="block font-medium">
                          {t("adminNodes.details.automatic")}
                        </span>
                        <span className="mt-1 block text-sm text-text-secondary">
                          {t("adminNodes.details.automaticDescription")}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={automaticAllocation}
                        disabled={busy}
                        onChange={(event) => {
                          if (!event.target.checked && !manualAllocation)
                            return;
                          setAutomaticAllocation(event.target.checked);
                        }}
                        className="h-5 w-5 accent-primary"
                      />
                    </label>
                  </div>
                </section>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !name.trim() ||
                      (canAssignLocation && (!regionId || !locationId))
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white disabled:opacity-50"
                  >
                    <Save size={18} aria-hidden="true" />
                    {busy
                      ? t("adminNodes.details.saving")
                      : t("adminNodes.details.save")}
                  </button>
                </div>
              </fieldset>
            </form>
          ) : tab === "network" ? (
            <NodeDomainNetwork nodeId={node.id} />
          ) : tab === "services" ? (
            <NodeServices key={node.id} nodeId={node.id} />
          ) : tab === "agent" ? (
            <NodeAgent
              node={node}
              canReadServices={!!permissions?.includes("service:read:any")}
              onServices={() => changeTab("services")}
            />
          ) : (
            <section className="rounded-2xl border border-border-subtle bg-surface p-6">
              <h2 className="text-xl font-semibold">
                {t(`adminNodes.tabs.${tab}`)}
              </h2>
              <p className="mt-4 text-sm text-text-secondary">
                {t("adminNodes.details.placeholder")}
              </p>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
