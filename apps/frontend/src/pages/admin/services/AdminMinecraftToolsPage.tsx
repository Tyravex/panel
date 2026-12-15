import { useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AdminServiceHeader } from "@/features/services/components/AdminServiceHeader";
import { MinecraftToolsPanel } from "@/features/services/minecraft/tools/MinecraftToolsPanel";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
export function AdminMinecraftToolsPage() {
  const { id = "" } = useParams(),
    [params, setParams] = useSearchParams(),
    { t } = useTranslation(),
    guard = useUnsavedChanges(false);
  const sections = [
    "worlds",
    "players",
    "minecraft-config",
    "minecraft-identity",
    "minecraft-diagnostics",
  ];
  const current = sections.includes(params.get("section") ?? "")
    ? params.get("section")!
    : "minecraft-config";
  return (
    <div className="space-y-5">
      <AdminServiceHeader
        id={id}
        title={t("services.workspace.navigationGroups.minecraft")}
      />
      <nav className="flex flex-wrap gap-2">
        {sections.map((section) => (
          <button
            type="button"
            key={section}
            className={`mc-button ${current === section ? "text-primary" : ""}`}
            onClick={() => guard.requestAction(() => setParams({ section }))}
          >
            {t(`dashboard.workspace.tabs.${section}`)}
          </button>
        ))}
      </nav>
      <MinecraftToolsPanel key={current} id={id} section={current} admin />
    </div>
  );
}
