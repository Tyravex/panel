import { useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { ConfigurationEditor } from "../system/components/ConfigurationEditor";
import { PanelUpdates } from "./PanelUpdates";
import { PanelUpdateConfiguredFields } from "./components/PanelUpdateConfiguredFields";
import { PanelUpdateHistory } from "./components/PanelUpdateHistory";
import { usePanelInstaller } from "./hooks/usePanelInstaller";
import { isActiveInstallation } from "./model/deployment-state";
import { prepareRecoveryPage } from "./model/offline-recovery";
import { PanelDeploymentCenter } from "./components/PanelDeploymentCenter";

export function PanelUpdateWorkspace() {
  const { t } = useTranslation(),
    [search, setSearch] = useSearchParams();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const sessionKey = `${user?.id ?? "none"}:${session}`;
  const tab = ["panel", "history", "settings"].includes(search.get("tab") ?? "")
    ? search.get("tab")!
    : "panel";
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
    if (active && tab === "panel" && search.get("operation") !== active.id) {
      const next = new URLSearchParams(search);
      next.set("operation", active.id);
      setSearch(next, { replace: true });
    }
  }, [active, tab, search, setSearch]);
  if (focused && tab === "panel")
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
        <button
          type="button"
          className="text-sm text-text-secondary hover:text-primary"
          onClick={() =>
            setSearch({
              tab:
                focused.status === "RUNNING" ||
                focused.status === "PENDING" ||
                focused.status === "UNKNOWN"
                  ? "history"
                  : "panel",
            })
          }
        >
          {t("common.back")}
        </button>
      </div>
    );
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold">{t("panelUpdates.title")}</h1>
        <p className="mt-2 text-sm text-text-secondary">
          {t("panelUpdates.description")}
        </p>
      </header>
      <nav
        aria-label={t("panelUpdates.title")}
        className="flex flex-wrap gap-2 rounded-2xl border border-border-subtle bg-surface p-2"
      >
        {["panel", "history", "settings"].map((item) => (
          <button
            key={item}
            type="button"
            aria-current={tab === item ? "page" : undefined}
            className={`rounded-xl px-4 py-2 text-sm ${tab === item ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-primary/5"}`}
            onClick={() => setSearch({ tab: item })}
          >
            {t(`panelUpdates.tabs.${item}`)}
          </button>
        ))}
      </nav>
      {tab === "panel" && <PanelUpdates />}
      {tab === "settings" && (
        <ConfigurationEditor
          section="updates"
          permissions={user?.permissions ?? []}
          sessionKey={sessionKey}
          renderFields={PanelUpdateConfiguredFields}
          showHistory={false}
        />
      )}
      {tab === "history" && <PanelUpdateHistory sessionKey={sessionKey} />}
    </div>
  );
}
