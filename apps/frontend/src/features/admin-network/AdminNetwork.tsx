import { NavLink } from "react-router-dom";
import { Network } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminDomains } from "@/features/domains/AdminDomains";
import { networkPath, type NetworkView } from "./config/networkNavigation";
import { NetworkNodesView } from "./components/NetworkNodesView";
import { NetworkPoolsView } from "./components/NetworkPoolsView";

export function AdminNetwork({ view }: { view: NetworkView }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const refreshing =
    useIsFetching({ queryKey: ["admin-network"] }) +
    useIsFetching({ queryKey: ["domain-administration"] }) +
    useIsFetching({ queryKey: ["admin-domain-assignments"] });
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold">
            <Network className="text-primary" />
            {t(
              view === "overview"
                ? "network.admin.title"
                : `network.admin.tabs.${view}`,
            )}
          </h1>
          <p className="mt-2 max-w-4xl text-sm text-text-secondary">
            {t("network.admin.description")}
          </p>
        </div>
        <button
          type="button"
          disabled={!!refreshing}
          onClick={() => {
            void Promise.all([
              client.invalidateQueries({ queryKey: ["admin-network"] }),
              client.invalidateQueries({ queryKey: ["domain-administration"] }),
              client.invalidateQueries({
                queryKey: ["admin-domain-assignments"],
              }),
            ]);
          }}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
        >
          {t("common.refresh")}
        </button>
      </header>
      {view === "domains" ? (
        <AdminDomains embedded />
      ) : view === "ports" ? (
        <NetworkPoolsView />
      ) : (
        <>
          <NetworkNodesView view={view} />
          {view === "overview" && permissions.includes("domain:read") && (
            <NavLink
              to={networkPath("domains")}
              className="block rounded-2xl border border-primary/25 bg-primary/5 p-5 text-primary"
            >
              {t("network.admin.openDomains")}
            </NavLink>
          )}
        </>
      )}
    </div>
  );
}
