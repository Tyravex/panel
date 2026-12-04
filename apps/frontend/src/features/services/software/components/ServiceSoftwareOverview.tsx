import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeft,
  Boxes,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wrench,
  ScanSearch,
} from "lucide-react";
import { useServiceSoftware } from "@/features/services/software/hooks/useServiceSoftware";
import { softwareApi } from "@/features/services/software/api/softwareApi";
import { SoftwareIdentity } from "@/features/services/software/components/SoftwareIdentity";
import { SoftwareHistory } from "@/features/services/software/components/SoftwareHistory";
import { softwareError } from "@/features/services/software/lib/softwareError";
import { SoftwareOperationProgress } from "@/features/services/software/components/SoftwareOperationProgress";
import { SoftwareRecoveryPanel } from "@/features/services/software/components/SoftwareRecoveryPanel";

export function ServiceSoftwareOverview({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  const { t } = useTranslation();
  const query = useServiceSoftware(id, true, admin);
  const servicePath = `${admin ? "/admin" : ""}/services/${id}`;
  const client = useQueryClient();
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState("");
  const view = query.data;
  const actions = [
    { id: "CHANGE", Icon: Boxes },
    { id: "REINSTALL", Icon: RotateCcw },
    { id: "ADOPT", Icon: Wrench },
    { id: "RESET", Icon: Trash2 },
  ] as const;
  const destination = versionOnly ? "version" : "software";
  const enabled = !!view?.canManage && view.agentReady && !view.active;
  return (
    <div className="space-y-6">
      {!versionOnly && (
        <Link
          to={
            admin || versionOnly ? servicePath : `${servicePath}/configuration`
          }
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} />
          {t(
            versionOnly
              ? "services.workspace.console.title"
              : "services.configuration.title",
          )}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            {t(
              versionOnly
                ? "services.minecraftTools.versionTitle"
                : "services.software.title",
            )}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t(
              versionOnly
                ? "services.minecraftTools.versionHelp"
                : "services.software.description",
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="rounded-xl border border-border-subtle p-3"
          aria-label={t("common.refresh")}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-red-300">
          {softwareError(query.error, t)}
        </p>
      )}
      {view && (
        <>
          <SoftwareIdentity view={view} />
          {!view.storageReady && (
            <p
              role="alert"
              className="rounded-xl border border-amber-400/30 p-4 text-sm text-amber-200"
            >
              {t("services.software.migrationRequired")}
            </p>
          )}
          {!view.agentReady && (
            <p
              role="status"
              className="rounded-xl border border-amber-400/30 p-4 text-sm text-amber-200"
            >
              {t("services.software.agentRequired")}
            </p>
          )}
          {view.active && <SoftwareOperationProgress operation={view.active} />}
          <SoftwareRecoveryPanel view={view} admin={admin} />
          <div className="grid gap-4 md:grid-cols-2">
            {actions
              .filter((a) => !versionOnly || a.id === "CHANGE")
              .filter(
                (a) => a.id !== "ADOPT" || view.identity.family === "minecraft",
              )
              .filter((a) => a.id !== "RESET" || view.canReset)
              .filter(
                (a) =>
                  a.id !== "CHANGE" || view.identity.family === "minecraft",
              )
              .map(({ id: action, Icon }) => (
                <section
                  key={action}
                  className={`rounded-2xl border bg-surface p-5 ${action === "RESET" ? "border-red-400/25" : "border-border-subtle"}`}
                >
                  <Icon
                    size={24}
                    className={
                      action === "RESET" ? "text-red-300" : "text-primary"
                    }
                  />
                  <h2 className="mt-3 text-lg font-semibold">
                    {t(`services.software.actions.${action}`)}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-text-secondary">
                    {t(`services.software.actionHelp.${action}`)}
                  </p>
                  {enabled && (
                    <Link
                      to={`${servicePath}/${destination}/change?action=${action}`}
                      className={`mt-4 inline-flex rounded-xl border px-4 py-2 text-sm font-medium ${action === "RESET" ? "border-red-400/30 text-red-300" : "border-primary/30 text-primary"}`}
                    >
                      {t("services.software.configure")}
                    </Link>
                  )}
                </section>
              ))}
          </div>
          <button
            type="button"
            disabled={!view.agentReady || !view.storageReady || detecting}
            onClick={async () => {
              setError("");
              setDetecting(true);
              try {
                await softwareApi.detect(id, admin);
                await client.invalidateQueries({
                  queryKey: ["service-software", id],
                });
              } catch (e) {
                setError(softwareError(e, t));
              } finally {
                setDetecting(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-3 text-sm disabled:opacity-40"
          >
            <ScanSearch size={17} />
            {t("services.software.detect")}
          </button>
          {error && (
            <p role="alert" className="text-red-300">
              {error}
            </p>
          )}
          <SoftwareHistory view={view} admin={admin} />
        </>
      )}
    </div>
  );
}
