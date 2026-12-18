import {
  SYSTEM_OPERATION_KINDS,
  SYSTEM_OPERATION_STATUSES,
  type SystemOperationHistoryQuery,
  type SystemOperationKind,
} from "@shared/types";

export type OperationsView = "history" | "backups" | "mail";
export function operationKinds(
  permissions: readonly string[],
): SystemOperationKind[] {
  return SYSTEM_OPERATION_KINDS.filter((kind) =>
    permissions.includes(
      kind === "PANEL_BACKUP" || kind === "BACKUP_VERIFY"
        ? "backup:read"
        : kind === "SYSTEM_ALERT"
          ? "system:read"
          : "mail:read",
    ),
  );
}
/** URL filters are presentation state only. The API independently enforces the same permission boundaries. */
export function readOperationFilters(search: URLSearchParams): {
  view: OperationsView;
  query: SystemOperationHistoryQuery;
} {
  const rawView = search.get("view");
  const view: OperationsView =
    rawView === "backups" || rawView === "mail" ? rawView : "history";
  const kind =
    search.get("kind") ??
    (view === "backups"
      ? "PANEL_BACKUP"
      : view === "mail"
        ? "MAIL_TEST"
        : "all");
  const status = search.get("status"),
    rawPage = search.get("page") ?? "1";
  const page =
    /^\d+$/.test(rawPage) && Number(rawPage) >= 1 && Number(rawPage) <= 10000
      ? Number(rawPage)
      : 1;
  return {
    view,
    query: {
      kind:
        kind === "all" ||
        SYSTEM_OPERATION_KINDS.includes(kind as SystemOperationKind)
          ? (kind as SystemOperationHistoryQuery["kind"])
          : "all",
      status:
        status &&
        SYSTEM_OPERATION_STATUSES.includes(
          status as (typeof SYSTEM_OPERATION_STATUSES)[number],
        )
          ? (status as SystemOperationHistoryQuery["status"])
          : "all",
      page,
    },
  };
}
