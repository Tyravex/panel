import { RefreshCw, Search, ServerCog } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAgentInventory } from "./hooks/useAgentInventory";
import { AgentInventoryRow } from "./components/AgentInventoryRow";
export function AgentInventory() {
  const { t } = useTranslation();
  const state = useAgentInventory(),
    data = state.query.data;
  const button =
    "inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <ServerCog size={21} />
            {t("adminNodes.updates.inventory.title")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("adminNodes.updates.inventory.description")}
          </p>
        </div>
        <button
          className={button}
          type="button"
          disabled={state.query.isFetching}
          onClick={() => void state.query.refetch()}
        >
          <RefreshCw size={14} />
          {t("adminNodes.refresh")}
        </button>
      </header>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          state.navigate(1, state.draft);
        }}
      >
        <input
          className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
          maxLength={120}
          aria-label={t("adminNodes.updates.inventory.search")}
          placeholder={t("adminNodes.updates.inventory.search")}
          value={state.draft}
          onChange={(event) => state.setDraft(event.target.value)}
        />
        <button type="submit" className={button}>
          <Search size={14} />
          {t("adminNodes.updates.inventory.searchAction")}
        </button>
      </form>
      {state.query.isPending && <p role="status">{t("common.loading")}</p>}
      {state.query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {t("adminNodes.updates.errors.REQUEST_FAILED")}
        </p>
      )}
      {data && (
        <>
          {data.releaseError && (
            <p role="status" className="text-xs text-status-warning">
              {t("adminNodes.updates.releaseError")}
            </p>
          )}
          <section
            aria-label={t("adminNodes.updates.inventory.agents")}
            className="overflow-hidden rounded-xl border border-border-subtle bg-surface"
          >
            {data.items.length ? (
              data.items.map((row) => (
                <AgentInventoryRow key={row.id} row={row} />
              ))
            ) : (
              <p className="p-6 text-sm text-text-secondary">
                {t("adminNodes.updates.inventory.empty")}
              </p>
            )}
          </section>
          <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary">
            <span>
              {t("adminNodes.updates.inventory.pagination", {
                page: data.page,
                total: data.total,
              })}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={button}
                disabled={state.page <= 1}
                onClick={() => state.navigate(state.page - 1)}
              >
                {t("adminNodes.updates.inventory.previous")}
              </button>
              <button
                type="button"
                className={button}
                disabled={state.page * data.pageSize >= data.total}
                onClick={() => state.navigate(state.page + 1)}
              >
                {t("adminNodes.updates.inventory.next")}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
