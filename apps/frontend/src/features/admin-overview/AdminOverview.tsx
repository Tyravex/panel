import { useQuery } from "@tanstack/react-query";
import { PanelUpdates } from "../admin-settings/updates/PanelUpdates";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useAuthStore } from "@/app/store/auth.store";
import { loadOverview } from "./overview.api";
import { OverviewMetrics } from "./OverviewMetrics";
import { OverviewNodes } from "./OverviewNodes";
import { usePanelBranding } from "@/shared/branding/branding";
export function AdminOverview() {
  const { t, i18n } = useTranslation();
  const { panelName } = usePanelBranding();
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  const query = useQuery({
    queryKey: ["admin-overview", userId, session],
    queryFn: ({ signal }) => loadOverview(signal),
    refetchInterval: 30000,
  });
  const data = query.data;
  const alerts = data
    ? [
        ...(data.nodes
          ?.filter((node) => node.status !== "ONLINE")
          .map((node) => ({
            key: node.id,
            text: t("appearance.overview.nodeOffline", { name: node.name }),
            href: `/admin/nodes/${encodeURIComponent(node.id)}`,
          })) ?? []),
        ...(data.services
          ?.filter((item) => item.installStatus === "FAILED" && item._count > 0)
          .map((item) => ({
            key: "failed-services",
            text: t("appearance.overview.failedServices", {
              count: item._count,
            }),
            href: "/admin/services?status=FAILED",
          })) ?? []),
        ...(data.eggs?.some((item) => !item.isEnabled && item._count > 0)
          ? [
              {
                key: "eggs-pending",
                text: t("appearance.overview.eggsPending"),
                href: "/admin/eggs",
              },
            ]
          : []),
        ...(data.plugins?.some(
          (item) => item.status === "FAILED" && item._count > 0,
        )
          ? [
              {
                key: "plugins-failed",
                text: t("appearance.overview.pluginsFailed"),
                href: "/admin/plugins",
              },
            ]
          : []),
      ]
    : [];
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
          {panelName}
        </p>
        <h1 className="text-3xl font-bold">{t("appearance.overview.title")}</h1>
        <p className="mt-2 text-text-secondary">
          {t("appearance.overview.description")}
        </p>
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      <PanelUpdates compact />
      {query.isError && (
        <div
          role="alert"
          className="rounded-xl border border-status-danger/30 p-4"
        >
          <p>{t("appearance.failed")}</p>
          <button
            onClick={() => {
              void query.refetch();
            }}
            className="mt-2 text-primary"
          >
            {t("common.refresh")}
          </button>
        </div>
      )}
      {data && (
        <>
          <OverviewMetrics data={data} />
          <section className="rounded-2xl border border-border-subtle bg-surface p-5">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              {alerts.length ? (
                <AlertTriangle size={20} className="text-status-warning" />
              ) : (
                <CheckCircle2 size={20} className="text-status-success" />
              )}
              {t("appearance.overview.attention")}
            </h2>
            {alerts.length ? (
              <ul className="divide-y divide-border-subtle">
                {alerts.map((alert) => (
                  <li key={alert.key}>
                    <Link
                      className="block py-3 text-sm text-primary hover:underline"
                      to={alert.href}
                    >
                      {alert.text}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-secondary">
                {t("appearance.overview.noAlerts")}
              </p>
            )}
          </section>
          {data.nodes && <OverviewNodes nodes={data.nodes} />}
          <section className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <h2 className="text-lg font-semibold">
              {t("appearance.overview.system")}
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              {t("appearance.overview.measuredAt")}:{" "}
              {new Intl.DateTimeFormat(i18n.language, {
                dateStyle: "medium",
                timeStyle: "medium",
              }).format(new Date(data.measuredAt))}
            </p>
            <p className="mt-2 text-sm text-text-secondary">
              {t("appearance.overview.systemHint")}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
