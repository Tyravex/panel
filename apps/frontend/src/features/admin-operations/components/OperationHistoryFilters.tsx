import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SYSTEM_OPERATION_STATUSES,
  type SystemOperationHistoryQuery,
  type SystemOperationKind,
} from "@shared/types";

export function OperationHistoryFilters({
  query,
  kinds,
  fetching,
  onFilter,
  onRefresh,
}: {
  query: SystemOperationHistoryQuery;
  kinds: readonly SystemOperationKind[];
  fetching: boolean;
  onFilter(field: "kind" | "status", value: string): void;
  onRefresh(): void;
}) {
  const { t } = useTranslation(),
    label = (key: string) => t(`adminSettings.workspace.operations.${key}`);
  const select =
    "min-w-0 max-w-full rounded-lg border border-border-subtle bg-background px-3 py-2 text-sm";
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-44 flex-1 gap-1.5 text-xs text-text-secondary">
        <span>{label("kindLabel")}</span>
        <select
          value={query.kind ?? "all"}
          onChange={(event) => onFilter("kind", event.target.value)}
          className={select}
        >
          <option value="all">{label("allKinds")}</option>
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {label(`kind.${kind}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-40 flex-1 gap-1.5 text-xs text-text-secondary">
        <span>{label("statusLabel")}</span>
        <select
          value={query.status ?? "all"}
          onChange={(event) => onFilter("status", event.target.value)}
          className={select}
        >
          <option value="all">{label("allStatuses")}</option>
          {SYSTEM_OPERATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`adminSettings.operations.status${status}`)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={fetching}
        onClick={onRefresh}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
      >
        <RefreshCw
          size={14}
          className={fetching ? "animate-spin" : undefined}
        />
        {t("common.refresh")}
      </button>
    </div>
  );
}
