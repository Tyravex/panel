import { useTranslation } from "react-i18next";

export function ListPagination({
  total,
  page,
  pageSize,
  busy,
  onPage,
}: {
  total: number;
  page: number;
  pageSize: number;
  busy: boolean;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  const last = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4 text-sm">
      <p className="text-text-secondary">
        {t("network.admin.pagination", { page, pages: last, count: total })}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || page <= 1}
          onClick={() => onPage(page - 1)}
          className="rounded-xl border border-border-subtle px-3 py-2 disabled:opacity-40"
        >
          {t("network.admin.previous")}
        </button>
        <button
          type="button"
          disabled={busy || page >= last}
          onClick={() => onPage(page + 1)}
          className="rounded-xl border border-border-subtle px-3 py-2 disabled:opacity-40"
        >
          {t("network.admin.next")}
        </button>
      </div>
    </div>
  );
}
