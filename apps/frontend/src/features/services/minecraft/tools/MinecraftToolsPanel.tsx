import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useMinecraftAvailability } from "./hooks/useMinecraftTools";
import { useServiceRuntime } from "../../workspace/hooks/useServiceRuntime";
import { useRuntimeFreshness } from "../../workspace/hooks/useRuntimeFreshness";
import { MinecraftConfiguration } from "./configuration/MinecraftConfiguration";
import { MinecraftPresentation } from "./presentation/MinecraftPresentation";
import { MinecraftWorlds } from "./worlds/MinecraftWorlds";
import { MinecraftPlayers } from "./players/MinecraftPlayers";
import { MinecraftDiagnostics } from "./diagnostics/MinecraftDiagnostics";
import { MinecraftActionFeedback } from "./components/MinecraftActionFeedback";
import "./minecraft-tools.css";
export function MinecraftToolsPanel({
  id,
  section,
  admin = false,
}: {
  id: string;
  section: string;
  admin?: boolean;
}) {
  const { t } = useTranslation(),
    client = useQueryClient(),
    availability = useMinecraftAvailability(id, admin),
    status = useServiceRuntime(id, !!availability.data?.agentReady, admin);
  const fresh = useRuntimeFreshness(status.dataUpdatedAt, 15000);
  const ready = availability.data?.agentReady && availability.data.installed,
    stopped =
      status.isSuccess &&
      !status.isError &&
      fresh &&
      status.data.running === false;
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {t(`dashboard.workspace.tabs.${section}`)}
        </h2>
        <button
          type="button"
          className="mc-button"
          onClick={() => {
            void client.invalidateQueries({
              queryKey: ["minecraft-tools", id],
            });
          }}
        >
          {t("common.refresh")}
        </button>
      </div>
      {availability.isPending && <p role="status">{t("common.loading")}</p>}
      <MinecraftActionFeedback error={availability.error} />
      {availability.data && !ready && (
        <p
          role="status"
          className="rounded-xl border border-amber-400/30 p-4 text-sm text-amber-200"
        >
          {t("services.minecraftTools.agentRequired")}
        </p>
      )}
      {ready &&
        availability.data &&
        (section === "worlds" ? (
          <MinecraftWorlds
            id={id}
            admin={admin}
            availability={availability.data}
            stopped={stopped}
          />
        ) : section === "players" ? (
          <MinecraftPlayers
            id={id}
            admin={admin}
            availability={availability.data}
          />
        ) : section === "minecraft-config" ? (
          <MinecraftConfiguration
            id={id}
            admin={admin}
            canManage={availability.data.canManage}
            stopped={stopped}
          />
        ) : section === "minecraft-identity" ? (
          <MinecraftPresentation
            id={id}
            admin={admin}
            canManage={availability.data.canManage}
            stopped={stopped}
          />
        ) : (
          <MinecraftDiagnostics
            id={id}
            admin={admin}
            availability={availability.data}
            stopped={stopped}
          />
        ))}
    </section>
  );
}
