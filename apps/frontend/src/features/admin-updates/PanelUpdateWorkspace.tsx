import { NavLink, Link, useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import {
  History,
  LayoutDashboard,
  RefreshCw,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ConfigurationEditor } from "@/features/admin-settings/system/components/ConfigurationEditor";
import { PanelUpdates } from "./PanelUpdates";
import {
  GeneralConfiguredFields,
  AdvancedConfiguredFields,
} from "./components/PanelUpdateConfiguredFields";
import { PanelUpdateHistory } from "./components/PanelUpdateHistory";
import { usePanelInstaller } from "./hooks/usePanelInstaller";
import { isActiveInstallation } from "./model/deployment-state";
import { prepareRecoveryPage } from "./model/offline-recovery";
import { PanelDeploymentCenter } from "./components/PanelDeploymentCenter";
import {
  advancedUpdateFields,
  generalUpdateFields,
  updateViews,
  updateViewPath,
  type UpdateView,
} from "./config/navigation";

const icons = {
  overview: LayoutDashboard,
  history: History,
  settings: Settings2,
  advanced: SlidersHorizontal,
};
export function PanelUpdateWorkspace({
  view = "overview",
}: {
  view?: UpdateView;
}) {
  const { t } = useTranslation(),
    [search, setSearch] = useSearchParams();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const sessionKey = `${user?.id ?? "none"}:${session}`;
  const installer = usePanelInstaller();
  const active = installer.data?.operations.find(isActiveInstallation);
  const focused =
    installer.data?.operations.find(
      (row) =>
        row.operation === "INSTALL" && row.id === search.get("operation"),
    ) ?? active;
  useEffect(() => {
    void prepareRecoveryPage();
  }, []);
  useEffect(() => {
    if (
      active &&
      view === "overview" &&
      search.get("operation") !== active.id
    ) {
      const next = new URLSearchParams(search);
      next.set("operation", active.id);
      setSearch(next, { replace: true });
    }
  }, [active, view, search, setSearch]);
  if (focused && view === "overview")
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {installer.isError && !installer.reconnecting && (
          <p role="alert" className="text-sm text-rose-400">
            {t("common.error")}
          </p>
        )}
        <PanelDeploymentCenter
          row={focused}
          reconnecting={installer.reconnecting}
        />
        <Link
          className="inline-flex py-2 text-sm text-primary"
          to={updateViewPath(
            isActiveInstallation(focused) ? "history" : "overview",
          )}
        >
          {t("common.back")}
        </Link>
      </div>
    );
  return (
    <div className="space-y-5">
      <header className="flex items-start gap-4">
        <span className="rounded-2xl border border-primary/25 bg-primary/15 p-3 text-primary">
          <RefreshCw size={28} />
        </span>
        <div>
          <p className="mb-1 text-xs font-medium text-primary">
            {t("panelUpdates.workspace.breadcrumb")}
          </p>
          <h1 className="text-2xl font-semibold sm:text-3xl">
            {t("panelUpdates.title")}
          </h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            {t("panelUpdates.workspace.description")}
          </p>
        </div>
      </header>
      <nav
        aria-label={t("panelUpdates.title")}
        className="flex flex-wrap gap-1 border-b border-border-subtle pb-2"
      >
        {updateViews.map((item) => {
          const Icon = icons[item];
          return (
            <NavLink
              key={item}
              end
              to={updateViewPath(item)}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition ${isActive ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-primary/5"}`
              }
            >
              <Icon size={17} />
              {t(`panelUpdates.workspace.tabs.${item}`)}
            </NavLink>
          );
        })}
      </nav>
      {view === "overview" && <PanelUpdates />}
      {(view === "settings" || view === "advanced") && (
        <ConfigurationEditor
          key={view}
          section="updates"
          permissions={user?.permissions ?? []}
          sessionKey={sessionKey}
          titleKey={`panelUpdates.workspace.tabs.${view}`}
          fields={
            view === "settings" ? generalUpdateFields : advancedUpdateFields
          }
          renderFields={
            view === "settings"
              ? GeneralConfiguredFields
              : AdvancedConfiguredFields
          }
          showHistory={false}
        />
      )}
      {view === "history" && <PanelUpdateHistory sessionKey={sessionKey} />}
    </div>
  );
}
