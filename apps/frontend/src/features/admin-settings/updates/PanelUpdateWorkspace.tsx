import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { ConfigurationEditor } from "../system/components/ConfigurationEditor";
import { PanelUpdates } from "./PanelUpdates";
import { PanelUpdateConfiguredFields } from "./components/PanelUpdateConfiguredFields";
import { PanelUpdateHistory } from "./components/PanelUpdateHistory";

export function PanelUpdateWorkspace() {
  const { t } = useTranslation(),
    [search, setSearch] = useSearchParams();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const sessionKey = `${user?.id ?? "none"}:${session}`;
  const tab = ["panel", "history", "settings"].includes(search.get("tab") ?? "")
    ? search.get("tab")!
    : "panel";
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
