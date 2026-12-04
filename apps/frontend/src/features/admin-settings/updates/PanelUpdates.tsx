import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import type { PanelReleaseStatus } from "@shared/types";
import { useState } from "react";

export function PanelUpdates({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [checkFailed, setCheckFailed] = useState(false);
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.sessionVersion);
  const read = !!user?.permissions?.includes("settings:read");
  const manage = !!user?.permissions?.includes("settings:manage");
  const query = useQuery({
    queryKey: ["panel-releases", user?.id, session],
    enabled: read,
    queryFn: async ({ signal }) =>
      (await api.get<PanelReleaseStatus>("/admin/panel-updates", { signal }))
        .data,
    staleTime: 60_000,
    refetchInterval: (data) =>
      data.state.data?.checking ? 2000 : 6 * 60 * 60 * 1000,
  });
  const data = query.data;
  if (!read || (compact && !data?.updateAvailable)) return null;
  return (
    <section className="space-y-4 rounded-2xl border border-primary/30 bg-primary/5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Download size={20} />
          {t(
            data?.updateAvailable
              ? "panelUpdates.available"
              : "panelUpdates.title",
          )}
        </h2>
        {compact ? (
          <Link
            className="text-sm text-primary"
            to="/admin/settings/system/updates"
          >
            {t("panelUpdates.details")}
          </Link>
        ) : (
          <button
            disabled={!manage || data?.checking || query.isFetching}
            type="button"
            onClick={async () => {
              setCheckFailed(false);
              try {
                await api.post("/admin/panel-updates/check");
                await query.refetch();
              } catch {
                setCheckFailed(true);
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
          >
            <RefreshCw size={16} />
            {t("panelUpdates.check")}
          </button>
        )}
      </div>
      {data && (
        <p className="text-sm">
          {t("panelUpdates.current")}: <code>{data.current.version}</code>
          {data.latest && (
            <>
              {" "}
              · {t("panelUpdates.latest")}: <code>{data.latest.version}</code>
            </>
          )}
        </p>
      )}
      {(query.isError || checkFailed) && (
        <p role="alert" className="text-sm text-red-300">
          {t("common.error")}
        </p>
      )}
      {data?.error && (
        <p role="status" className="text-sm text-amber-300">
          {t(`panelUpdates.errors.${data.error}`)}
        </p>
      )}
      {data?.checking && (
        <p role="status" className="text-sm">
          {t("panelUpdates.checking")}
        </p>
      )}
      {!compact && (
        <>
          <p className="text-sm text-text-secondary">
            {t(
              data?.installation === "development"
                ? "panelUpdates.developmentHelp"
                : "panelUpdates.releaseHelp",
            )}
          </p>
          {data?.latest && (
            <details className="rounded-xl border border-border-subtle p-4">
              <summary className="cursor-pointer text-sm font-medium">
                {t("panelUpdates.changelog")}
              </summary>
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm leading-6">
                {data.latest.notes || t("panelUpdates.noNotes")}
              </pre>
              <a
                href={data.latest.url}
                rel="noopener noreferrer"
                target="_blank"
                className="mt-3 inline-flex items-center gap-2 text-sm text-primary"
              >
                {t("panelUpdates.github")}
                <ExternalLink size={14} />
              </a>
            </details>
          )}
          <ol className="list-inside list-decimal space-y-2 text-sm text-text-secondary">
            {[
              "verify",
              "backup",
              "maintenance",
              "stage",
              "migrate",
              "health",
            ].map((step) => (
              <li key={step}>{t(`panelUpdates.steps.${step}`)}</li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
