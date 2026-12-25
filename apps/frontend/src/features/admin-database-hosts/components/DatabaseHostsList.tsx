import { useState } from "react";
import { Link } from "react-router-dom";
import { Database, Plus, RefreshCw, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";
import { formStyles } from "@/shared/ui/form/styles";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import { useDatabaseHosts } from "../hooks/useDatabaseHosts";
import { databaseEngines } from "../model/host-form";
import { databaseHostsPath } from "../api/adminDatabaseHostsApi";
import { DatabaseHostsTable } from "./DatabaseHostsTable";

export function DatabaseHostsList() {
  const { t } = useTranslation();
  const state = useDatabaseHosts();
  const { confirm, confirmationDialog } = useConfirmation();
  const [query, setQuery] = useState(""),
    [engine, setEngine] = useState(""),
    [enabled, setEnabled] = useState("all"),
    [page, setPage] = useState(1);
  // Search names and engines; privacy-masked addresses are not searchable through a side channel.
  const filtered = state.hosts.filter(
    (host) =>
      `${host.name} ${host.engine}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!engine || host.engine === engine) &&
      (enabled === "all" || host.enabled === (enabled === "enabled")),
  );
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 20)),
  );
  return (
    <div className="space-y-5">
      {confirmationDialog}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Database size={22} className="text-primary" />
            {t("serviceDatabases.hostsTitle")}
          </h1>
          <p className="max-w-3xl text-sm text-text-secondary">
            {t("serviceDatabases.hostsHelp")}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className={formStyles.secondary}
            disabled={state.loading || !!state.busyId}
            onClick={state.reload}
          >
            <RefreshCw
              size={15}
              className={
                state.loading ? "animate-spin motion-reduce:animate-none" : ""
              }
            />
            {t("serviceDatabases.adminHosts.refresh")}
          </button>
          <Link className={formStyles.primary} to={`${databaseHostsPath}/new`}>
            <Plus size={15} />
            {t("serviceDatabases.addHost")}
          </Link>
        </div>
      </header>
      {state.error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-300"
        >
          {state.error}
        </p>
      )}
      <SurfaceCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <span>
            {t("serviceDatabases.adminHosts.summary", {
              count: state.hosts.length,
              enabled: state.hosts.filter((host) => host.enabled).length,
              databases: state.hosts.reduce(
                (sum, host) => sum + host.databaseCount,
                0,
              ),
            })}
          </span>
          <span>{t("serviceDatabases.adminHosts.checksHint")}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-48 flex-1">
            <Search
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
            />
            <input
              className={`${formStyles.input} pl-9`}
              aria-label={t("serviceDatabases.adminHosts.search")}
              placeholder={t("serviceDatabases.adminHosts.search")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            className={`${formStyles.input} sm:w-44`}
            aria-label={t("serviceDatabases.engine")}
            value={engine}
            onChange={(event) => {
              setEngine(event.target.value);
              setPage(1);
            }}
          >
            <option value="">
              {t("serviceDatabases.workspace.allEngines")}
            </option>
            {databaseEngines.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            className={`${formStyles.input} sm:w-44`}
            aria-label={t("serviceDatabases.adminHosts.availability")}
            value={enabled}
            onChange={(event) => {
              setEnabled(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">
              {t("serviceDatabases.adminHosts.allStatuses")}
            </option>
            <option value="enabled">{t("serviceDatabases.enabled")}</option>
            <option value="disabled">{t("serviceDatabases.disabled")}</option>
          </select>
        </div>
        {state.loading ? (
          <p
            role="status"
            className="py-8 text-center text-sm text-text-secondary"
          >
            {t("serviceDatabases.workspace.loading")}
          </p>
        ) : state.ready ? (
          <>
            <div className="-mx-4 sm:-mx-5 lg:-mx-4">
              <DatabaseHostsTable
                hosts={filtered.slice((currentPage - 1) * 20, currentPage * 20)}
                checks={state.checks}
                busyId={state.busyId}
                testingId={state.testingId}
                onTest={(id) => void state.operate(id, "test")}
                onRemove={async (host) => {
                  if (
                    await confirm(
                      t("serviceDatabases.adminHosts.deleteConfirm", {
                        name: host.name,
                      }),
                    )
                  )
                    await state.operate(host.id, "remove");
                }}
              />
            </div>
            {!filtered.length && (
              <div className="space-y-2 py-9 text-center">
                <Database size={28} className="mx-auto text-text-secondary" />
                <p className="text-sm text-text-secondary">
                  {t(
                    state.hosts.length
                      ? "serviceDatabases.adminHosts.noResults"
                      : "serviceDatabases.adminHosts.empty",
                  )}
                </p>
              </div>
            )}
            {filtered.length > 20 && (
              <ListPagination
                total={filtered.length}
                page={currentPage}
                pageSize={20}
                busy={!!state.busyId}
                onPage={setPage}
              />
            )}
          </>
        ) : (
          !state.error && (
            <p className="py-6 text-sm text-amber-300">
              {t("serviceDatabases.migrationRequired")}
            </p>
          )
        )}
      </SurfaceCard>
    </div>
  );
}
