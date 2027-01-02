import type { ServiceSoftwareIdentity } from "@shared/types";
import { useTranslation } from "react-i18next";
import type { WorkspaceService } from "../service-workspace.types";

const engineNames: Record<string, string> = {
  vanilla: "Vanilla",
  paper: "Paper",
  folia: "Folia",
  canvas: "CanvasMC",
  spongevanilla: "SpongeVanilla",
  arclight: "Arclight",
  spigot: "Spigot",
  purpur: "Purpur",
  fabric: "Fabric",
  quilt: "Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
  nodejs: "Node.js",
  python: "Python",
  valheim: "Valheim",
  hytale: "Hytale",
  "7-days-to-die": "7 Days to Die",
  "steam-game": "SteamCMD",
};

export function WorkspaceSoftwareIdentity({
  service,
  identity,
}: {
  service: WorkspaceService;
  identity?: ServiceSoftwareIdentity;
}) {
  const { t } = useTranslation();
  const engine = identity?.detectedEngine ?? identity?.engine;
  const name =
    engine === "native-archive" || engine === "native-game"
      ? (service.egg?.name ?? service.category?.name)
      : engine === "custom"
        ? t("services.workspace.customSoftware")
        : engine && engine !== "other"
          ? (engineNames[engine] ?? engine)
          : (service.egg?.name ?? service.category?.name);
  if (!name) return null;
  const version =
    identity?.detectedVersion ??
    (identity?.detectedEngine && identity.detectedEngine !== identity.engine
      ? undefined
      : identity?.gameVersion);
  return (
    <p className="text-sm text-text-secondary">
      {name}
      {version ? ` · ${version}` : ""}
    </p>
  );
}
