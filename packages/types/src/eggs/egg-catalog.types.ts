/** Repository v1 metadata retained alongside the panel's normalized manifest. */
export interface EggApplicationCatalog {
  commit: string | null;
  applications: EggApplicationListing[];
}

export interface EggStartup {
  mode:
    | "npm-start"
    | "node-file"
    | "python-file"
    | "java-jar"
    | "valheim"
    | "native-game"
    | "steam-game"
    | "7-days-to-die"
    | "hytale";
  entrypoint?: string;
}

export interface EggApplication {
  description: string;
  author: string;
  version: string;
  repositoryUrl: string;
  reference: string;
  subdirectory: string;
  requirements?: string;
}

export interface EggProfile {
  /** Reviewed automation preset only; selection never enables a schedule or removes data. */
  automation?: "rust-wipe";
  artwork?: import("../artwork").EggArtwork;
  id: string;
  name: string;
  startup: EggStartup;
  runtimeVersion?: string;
  application?: EggApplication;
  install?: {
    mode: "nodejs" | "python";
    packageManager: "npm" | "pnpm" | "pip";
  };
  /** Replaces the Egg declarations; an empty list intentionally declares no variables. */
  variables?: { name: string; required: boolean; secret: boolean }[];
}

export interface EggApplicationListing {
  id: string;
  name: string;
  platform: "discord" | "twitch" | "teamspeak";
  runtime: "nodejs" | "python" | "go" | "rust" | "java" | "native";
  status: "INSTALLABLE" | "PREVIEW";
  upstreamUrl: string;
  description: string;
  requirements: string[];
  eggKey?: string;
  profileId?: string;
}

export interface EggCatalogOptions {
  /** Binds game profiles to a compiled recipe, never to catalog-supplied executable code. */
  gameRecipe?: string;
  proxy?: {
    engine: import("../services/minecraft/minecraft-proxy.types").MinecraftProxyEngine;
  };
  minecraft?: {
    engine?: import("../services/minecraft/minecraft-engine.types").MinecraftInstallEngine;
    versions: import("../services/minecraft/minecraft.types").MinecraftVersionPolicy;
  };
  contractVersion: 2;
  workingDirectory: "/app";
  install: {
    mode:
      | "nodejs"
      | "python"
      | "minecraft"
      | "minecraft-proxy"
      | "steamcmd"
      | "hytale"
      | "native-archive";
    packageManager: "npm" | "pnpm" | "pip" | "none";
  };
  startup: EggStartup;
  defaultVersion?: string;
  versions: { version: string; image: string }[];
  defaultProfile?: string;
  profiles: EggProfile[];
}

export interface EggProvenance {
  url: string;
  path: string;
  commit: string | null;
  sha256: string;
  importedAt: string;
}

export interface ServiceEggSelection {
  profileId?: string;
  runtimeVersion?: string;
}

export interface ServiceEnvironmentMetadata {
  configured: string[];
  required: string[];
  missing: string[];
}
