import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  SystemOperationHistoryQuery,
  SystemOperationKind,
} from "@shared/types";
import type { useOperationHistory } from "../hooks/useOperationHistory";
import type { SystemOperationAction } from "../hooks/useSystemOperationActions";
import { OperationHistoryFilters } from "./OperationHistoryFilters";
import { OperationHistoryItem } from "./OperationHistoryItem";

export function OperationHistoryPanel({
  history,
  query,
  kinds,
  selectedAllowed,
  permissions,
  busy,
  onFilter,
  onShowAvailable,
  onAction,
}: {
  history: ReturnType<typeof useOperationHistory>;
  query: SystemOperationHistoryQuery;
  kinds: readonly SystemOperationKind[];
  selectedAllowed: boolean;
  permissions: readonly string[];
  busy: boolean;
  onFilter(field: "kind" | "status" | "page", value: string): void;
  onShowAvailable(): void;
  onAction(action: SystemOperationAction): void;
}) {
  const { t } = useTranslation(),
    label = (key: string, values?: Record<string, unknown>) =>
      t(`adminSettings.workspace.operations.${key}`, values);
  const page = history.data?.page ?? query.page ?? 1,
    totalPages = Math.max(1, history.data?.totalPages ?? 1);
  return (
    <section
      aria-label={label("history")}
      className="space-y-4 rounded-xl border border-border-subtle bg-surface/40 p-4"
    >
      <div>
        <h2 className="text-base font-semibold">{label("history")}</h2>
        <p className="mt-1 text-xs text-text-secondary">
          {label("historyHelp")}
        </p>
      </div>
      <OperationHistoryFilters
        query={query}
        kinds={history.data?.allowedKinds ?? kinds}
        fetching={history.isFetching || !selectedAllowed}
        onFilter={onFilter}
        onRefresh={() => void history.refetch()}
      />
      {!selectedAllowed ? (
        <div
          role="alert"
          className="rounded-lg border border-status-warning/30 p-3 text-sm text-status-warning"
        >
          <p>{label("noAccess")}</p>
          <button
            type="button"
            onClick={onShowAvailable}
            className="mt-2 text-primary"
          >
            {label("showAvailable")}
          </button>
        </div>
      ) : (
        <>
          {history.isError && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger/30 p-3 text-sm text-status-danger"
            >
              <p>{label("loadFailed")}</p>
              <button
                type="button"
                disabled={history.isFetching}
                onClick={() => void history.refetch()}
                className="mt-2 text-primary disabled:opacity-40"
              >
                {t("common.retry")}
              </button>
            </div>
          )}
          {history.isPending ? (
            <p
              role="status"
              className="flex items-center gap-2 py-4 text-sm text-text-secondary"
            >
              <RefreshCw size={15} className="animate-spin" />
              {t("common.loading")}
            </p>
          ) : (
            history.data && (
              <>
                <p role="status" className="text-xs text-text-secondary">
                  {label("total", { count: history.data.total })}
                </p>
                {history.data.items.length ? (
                  <ul className="space-y-3">
                    {history.data.items.map((item) => (
                      <OperationHistoryItem
                        key={item.id}
                        item={item}
                        permissions={permissions}
                        busy={busy}
                        onAction={onAction}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-border-subtle p-5 text-center text-sm text-text-secondary">
                    {label("empty")}
                  </p>
                )}
                {totalPages > 1 && (
                  <nav
                    aria-label={label("pagination")}
                    className="flex flex-wrap items-center justify-center gap-3 text-sm"
                  >
                    <button
                      type="button"
                      disabled={history.isFetching || page <= 1}
                      onClick={() => onFilter("page", String(page - 1))}
                      className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
                    >
                      {t("common.previous")}
                    </button>
                    <span>{label("page", { page, pages: totalPages })}</span>
                    <button
                      type="button"
                      disabled={history.isFetching || page >= totalPages}
                      onClick={() => onFilter("page", String(page + 1))}
                      className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
                    >
                      {t("common.next")}
                    </button>
                  </nav>
                )}
              </>
            )
          )}
        </>
      )}
    </section>
  );
}
