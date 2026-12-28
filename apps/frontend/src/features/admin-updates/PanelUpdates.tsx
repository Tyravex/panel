import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  CircleHelp,
  Download,
  Package,
  Radio,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { usePanelReleases } from "./hooks/usePanelUpdates";
import { usePanelInstaller } from "./hooks/usePanelInstaller";
import { panelUpdatesApi } from "./api/panelUpdates.api";
import { panelUpdatesPath } from "./config/navigation";
import { releasePresentation } from "./model/presentation";
import { UpdateDeploymentWarning } from "./components/UpdateDeploymentWarning";
import { UpdateReleaseNotes } from "./components/UpdateReleaseNotes";
import { UpdateSystemState } from "./components/UpdateSystemState";
import { PanelUpdateInstaller } from "./components/PanelUpdateInstaller";
import { updateButton } from "./components/UpdateSurface";
export function PanelUpdates({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const read = !!user?.permissions?.includes("settings:read");
  const query = usePanelReleases(user?.id, session, read),
    installer = usePanelInstaller();
  const [checkFailed, setCheckFailed] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const data = query.data,
    state = releasePresentation(data, query.isError || checkFailed);
  const row = installer.data?.operations.find(
    (row) => row.operation === "INSTALL",
  );
  const executor = installer.data?.executor ?? data?.executor;
  if (!read || (compact && !data?.updateAvailable)) return null;
  const check = async () => {
    if (checkBusy) return;
    setCheckBusy(true);
    setCheckFailed(false);
    try {
      await panelUpdatesApi.check();
      await query.refetch();
    } catch {
      setCheckFailed(true);
    } finally {
      setCheckBusy(false);
    }
  };
  if (compact)
    return (
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-primary/5 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <Download size={18} />
            {t("panelUpdates.available")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {data?.current.version} → {data?.latest?.version}
          </p>
        </div>
        <Link className={updateButton} to={panelUpdatesPath}>
          {t("panelUpdates.details")}
        </Link>
      </section>
    );
  const current = state === "current",
    available = state === "available";
  const StatusIcon = current
    ? Check
    : available
      ? Download
      : state === "checking"
        ? RefreshCw
        : state === "unavailable"
          ? TriangleAlert
          : CircleHelp;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
          <div
            role="status"
            className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-xl border p-4 sm:gap-x-4 sm:p-5 ${current ? "border-emerald-500/30 bg-emerald-500/10" : available ? "border-primary/30 bg-primary/10" : "border-border-subtle bg-background/50"}`}
          >
            <span
              className={`row-start-1 rounded-full p-2 sm:row-span-2 sm:p-3 ${current ? "bg-emerald-500/20 text-emerald-400" : "bg-primary/15 text-primary"}`}
            >
              <StatusIcon className="size-6 sm:size-7" />
            </span>
            <h2 className="col-start-2 row-start-1 min-w-0 text-base font-semibold sm:text-lg">
              {t(`panelUpdates.workspace.states.${state}`)}
            </h2>
            <p className="col-span-2 text-sm leading-6 text-text-secondary sm:col-span-1 sm:col-start-2">
              {t(`panelUpdates.workspace.stateHelp.${state}`)}
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              {
                icon: Package,
                label: t("panelUpdates.current"),
                value: data?.current.version,
              },
              {
                icon: Download,
                label: t("panelUpdates.latest"),
                value: data?.latest?.version,
              },
              {
                icon: Radio,
                label: t("panelUpdates.fields.channel"),
                value: data?.policy
                  ? t(`panelUpdates.channels.${data.policy.channel}`)
                  : undefined,
              },
            ].map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="flex min-w-0 gap-3 rounded-xl border border-border-subtle bg-background/40 p-4"
              >
                <span className="h-fit rounded-lg bg-primary/10 p-2 text-primary">
                  <Icon size={21} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-text-secondary">{label}</p>
                  <p className="mt-1 break-words font-semibold">
                    {value ?? "—"}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              className={`${updateButton} bg-primary/15 text-primary`}
              type="button"
              disabled={
                !user?.permissions?.includes("settings:manage") ||
                checkBusy ||
                query.isFetching ||
                data?.checking
              }
              onClick={() => void check()}
            >
              <RefreshCw
                size={16}
                className={data?.checking ? "animate-spin" : ""}
              />
              {t("panelUpdates.check")}
            </button>
            <p className="text-xs text-text-secondary">
              {t("panelUpdates.lastChecked")}:{" "}
              {data?.checkedAt
                ? new Date(data.checkedAt).toLocaleString(i18n.resolvedLanguage)
                : t("panelUpdates.notChecked")}
            </p>
          </div>
          {data?.error && (
            <p className="text-sm text-amber-300">
              {t(`panelUpdates.errors.${data.error}`)}
            </p>
          )}
        </section>
        <UpdateDeploymentWarning row={row} />
        {data?.updateAvailable && (
          <PanelUpdateInstaller version={data.latest?.version} workflowOnly />
        )}
        <UpdateReleaseNotes release={data?.latest} />
      </div>
      <UpdateSystemState data={data} executor={executor} />
    </div>
  );
}
