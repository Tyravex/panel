import { useState } from "react";
import { useTranslation } from "react-i18next";
import { usePanelUpdateHistory } from "../hooks/usePanelUpdates";
import { ConfigurationHistory } from "@/features/admin-settings/system/components/ConfigurationHistory";
import { UpdateOperationHistory } from "./history/UpdateOperationHistory";

export function PanelUpdateHistory({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState("deployments");
  return (
    <div className="space-y-5">
      <nav
        className="flex flex-wrap gap-2"
        aria-label={t("panelUpdates.workspace.tabs.history")}
      >
        {["deployments", "checks", "configuration"].map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={tab === item}
            className={`rounded-xl border px-4 py-2 text-sm ${tab === item ? "border-primary/40 bg-primary/10 text-primary" : "border-border-subtle text-text-secondary"}`}
            onClick={() => setTab(item)}
          >
            {t(`panelUpdates.workspace.history.tabs.${item}`)}
          </button>
        ))}
      </nav>
      {tab === "deployments" && <UpdateOperationHistory />}
      {tab === "checks" && <UpdateCheckHistory sessionKey={sessionKey} />}{" "}
      {tab === "configuration" && (
        <ConfigurationHistory
          section="updates"
          sessionKey={sessionKey}
          canManage={false}
          onRestore={() => undefined}
        />
      )}
    </div>
  );
}
function UpdateCheckHistory({ sessionKey }: { sessionKey: string }) {
  const { t, i18n } = useTranslation(),
    [page, setPage] = useState(1);
  const query = usePanelUpdateHistory(sessionKey, page);
  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
        <h2 className="text-lg font-semibold">
          {t("panelUpdates.checkHistory")}
        </h2>
        <p className="text-sm text-text-secondary">
          {t("panelUpdates.historyHelp")}
        </p>
        {query.isPending && <p role="status">{t("common.loading")}</p>}
        {query.isError && (
          <p role="alert" className="text-rose-400">
            {t("common.error")}
          </p>
        )}
        {query.data?.length === 0 && (
          <p className="text-text-secondary">{t("panelUpdates.noHistory")}</p>
        )}
        {query.data?.map((row) => (
          <article
            key={row.id}
            className="flex flex-wrap justify-between gap-3 rounded-xl border border-border-subtle p-4 text-sm"
          >
            <div>
              <p>
                {new Date(row.createdAt).toLocaleString(i18n.resolvedLanguage)}
              </p>
              <p className="mt-1 text-text-secondary">
                {t(`panelUpdates.channels.${row.channel}`)} ·{" "}
                {row.version ?? t("panelUpdates.noRelease")}
              </p>
              {row.error && (
                <p className="mt-1 text-amber-300">
                  {t(`panelUpdates.errors.${row.error}`, {
                    defaultValue: t("common.error"),
                  })}
                </p>
              )}
            </div>
            <span
              className={
                row.result === "SUCCESS" ? "text-emerald-400" : "text-rose-400"
              }
            >
              {t(`panelUpdates.results.${row.result}`)}
            </span>
          </article>
        ))}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            {t("common.previous")}
          </button>
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
            disabled={(query.data?.length ?? 0) < 20 || query.isFetching}
            onClick={() => setPage(page + 1)}
          >
            {t("common.next")}
          </button>
        </div>
      </section>
    </div>
  );
}
