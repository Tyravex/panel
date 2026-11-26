import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ConfigurationSection } from "@shared/types";
import { configurationApi } from "../api/configuration.api";
export function ConfigurationHistory({
  section,
  sessionKey,
  canManage,
  onRestore,
}: {
  section: ConfigurationSection;
  sessionKey: string;
  canManage: boolean;
  onRestore: (value: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false),
    [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["configuration-history", sessionKey, section, page],
    queryFn: ({ signal }) => configurationApi.history(section, page, signal),
    enabled: open,
    retry: false,
    gcTime: 0,
  });
  return (
    <details
      className="rounded-2xl border border-border-subtle bg-surface p-5"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">
        {t("adminSettings.configuration.history")}
      </summary>
      <div className="mt-4 space-y-3">
        {query.isFetching && <p role="status">{t("common.loading")}</p>}
        {query.isError && (
          <p role="alert" className="text-rose-400">
            {t("adminSettings.configuration.error")}
          </p>
        )}
        {query.data?.map((revision) => (
          <article
            key={revision.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle p-4 text-sm"
          >
            <div>
              <p className="font-semibold">
                {t("adminSettings.configuration.version", {
                  version: revision.version,
                })}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                {revision.actorName} ·{" "}
                {new Date(revision.createdAt).toLocaleString(
                  i18n.resolvedLanguage,
                )}
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-primary"
                onClick={() => onRestore(revision.value)}
              >
                {t("adminSettings.configuration.restoreDraft")}
              </button>
            )}
          </article>
        ))}
        {query.data?.length === 0 && (
          <p className="text-sm text-text-secondary">
            {t("adminSettings.configuration.noHistory")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage((value) => value - 1)}
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
          >
            {t("common.previous")}
          </button>
          <button
            type="button"
            disabled={query.isFetching || (query.data?.length ?? 0) < 20}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
          >
            {t("common.next")}
          </button>
        </div>
      </div>
    </details>
  );
}
