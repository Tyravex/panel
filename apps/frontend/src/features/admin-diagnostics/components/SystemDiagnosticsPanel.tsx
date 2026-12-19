import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { diagnosticsApi } from "../api/diagnostics.api";
export function SystemDiagnosticsPanel({ sessionKey }: { sessionKey: string }) {
  const { t, i18n } = useTranslation(),
    label = (key: string) => t(`adminSettings.operations.${key}`);
  const query = useQuery({
    queryKey: ["system-diagnostics", sessionKey],
    queryFn: ({ signal }) => diagnosticsApi.read(signal),
    retry: false,
    gcTime: 0,
    staleTime: 30000,
  });
  const data = query.data,
    readiness = (value: boolean) => label(value ? "ready" : "missing");
  const formatGiB = (bytes: string) =>
    (Number(bytes) / 1073741824).toLocaleString(i18n.language, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{label("diagnostics")}</h1>
        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
        >
          {t("common.refresh")}
        </button>
      </header>
      {query.isPending && <p>{t("common.loading")}</p>}
      {query.isError && <p role="alert">{label("error")}</p>}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["database", data.health.database.status === "ok"],
              ["cache", data.health.cache.status === "ok"],
              ["securityKey", data.prerequisites.securityKeyReady],
              ["publicUrl", data.prerequisites.publicUrlConfigured],
              ["backupReady", data.backups.ready],
              ["mailReady", data.mail.ready],
            ].map(([key, ready]) => (
              <div
                key={String(key)}
                className="rounded-2xl border border-border-subtle bg-surface p-5"
              >
                <p className="text-sm text-text-secondary">
                  {label(String(key))}
                </p>
                <p
                  className={`mt-3 font-semibold ${ready ? "text-status-success" : "text-status-warning"}`}
                >
                  {readiness(Boolean(ready))}
                </p>
              </div>
            ))}
          </div>
          <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5 text-sm">
            <h3 className="font-semibold">{label("runtime")}</h3>
            <p>
              {t("adminSettings.operations.runtimeSummary", {
                node: data.process.nodeVersion,
                minutes: Math.floor(
                  data.process.uptimeSeconds / 60,
                ).toLocaleString(i18n.language),
                memory: (data.process.memoryBytes / 1048576).toLocaleString(
                  i18n.language,
                  { minimumFractionDigits: 1, maximumFractionDigits: 1 },
                ),
              })}
            </p>
            <p>
              {label("disk")}:{" "}
              {data.disk
                ? `${formatGiB(data.disk.availableBytes)} / ${formatGiB(data.disk.totalBytes)} GiB`
                : label("unavailable")}
            </p>
            <p>
              {label("certificate")}:{" "}
              {data.prerequisites.agentCertificateExpiresAt
                ? new Date(
                    data.prerequisites.agentCertificateExpiresAt,
                  ).toLocaleString(i18n.language)
                : label("unavailable")}
            </p>
            <p>
              {label("queue")}:{" "}
              {data.queue
                .map(
                  (item) =>
                    `${t(`services.jobs.statuses.${item.status}`, { defaultValue: label("unavailable") })}: ${item._count._all.toLocaleString(i18n.language)}`,
                )
                .join(" · ") || "0"}
            </p>
          </section>
          <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
            <h3 className="font-semibold">
              {label("agents")} ({data.nodes.total})
            </h3>
            <p className="text-sm text-text-secondary">{label("agentsHelp")}</p>
            {data.nodes.items.map((node) => (
              <article
                key={node.id}
                className="space-y-3 rounded-xl border border-border-subtle p-4"
              >
                <Link
                  to={`/admin/nodes/${encodeURIComponent(node.id)}`}
                  className="font-semibold text-primary"
                >
                  {node.name}
                </Link>
                <p
                  className={`text-sm ${node.connected ? "text-status-success" : "text-status-danger"}`}
                >
                  {label(node.connected ? "connected" : "disconnected")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(node.compatibility).map(
                    ([profile, state]) => (
                      <span
                        key={profile}
                        title={state.missing.join(", ")}
                        className={`rounded-lg border px-3 py-1 text-xs ${state.supported ? "border-status-success/30 text-status-success" : "border-status-warning/30 text-status-warning"}`}
                      >
                        {profile}: {readiness(state.supported)}
                      </span>
                    ),
                  )}
                </div>
              </article>
            ))}
            {!data.nodes.items.length && (
              <p className="text-sm">{label("noNodes")}</p>
            )}
          </section>
          <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
            <h3 className="font-semibold">{label("plugins")}</h3>
            {data.plugins.map((plugin) => (
              <p key={plugin.id} className="break-all text-sm">
                {plugin.id} · {plugin.version} ·{" "}
                {t(`adminPlugins.statuses.${plugin.status}`, {
                  defaultValue: label("unavailable"),
                })}
              </p>
            ))}
          </section>
          <p className="text-xs text-text-secondary">
            {new Date(data.measuredAt).toLocaleString(i18n.language)}
          </p>
        </>
      )}
    </div>
  );
}
