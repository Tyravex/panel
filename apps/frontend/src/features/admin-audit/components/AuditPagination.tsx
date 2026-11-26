import { useTranslation } from "react-i18next";
import { AUDIT_PAGE_SIZES, type AuditResponse } from "@shared/types";

export function AuditPagination({
  data,
  busy,
  goTo,
  setLimit,
}: {
  data: AuditResponse;
  busy: boolean;
  goTo: (page: number) => void;
  setLimit: (limit: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4 text-sm">
      <label className="flex items-center gap-2 text-text-secondary">
        {t("adminAudit.pageSize")}
        <select
          className="rounded-lg border border-border-subtle bg-background px-2 py-1.5"
          value={data.limit}
          disabled={busy}
          onChange={(event) => setLimit(event.target.value)}
        >
          {AUDIT_PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <span className="text-text-secondary">
        {t("adminAudit.pageOf", {
          page: data.page,
          pages: Math.max(1, data.pages),
        })}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || data.page <= 1}
          onClick={() => goTo(data.page - 1)}
          className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
        >
          {t("common.previous")}
        </button>
        <button
          type="button"
          disabled={busy || data.page >= data.pages}
          onClick={() => goTo(data.page + 1)}
          className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
        >
          {t("common.next")}
        </button>
      </div>
    </div>
  );
}
