import type { EggStartup } from "../eggs/egg-catalog.types";
import type { MinecraftServerArtifact } from "./minecraft/minecraft.types";
import type { ServiceSteamProject } from "./steam/steam.types";

/** Non-secret configuration. Execution and environment delivery require separate capabilities. */
export interface ServiceInstallCatalog {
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
  profileId: string | null;
  runtimeVersion: string | null;
}

export const SERVICE_INSTALL_CAPABILITIES = {
  decodeV1: "service.install.decode.v1",
  decodeV2: "service.install.decode.v2",
  executeV1: "service.install.v1",
  executeV2: "service.install.v2",
  secureEnvironment: "service.environment.secure.v1",
  diskQuota: "service.disk-quota.v1",
} as const;

export interface ServiceGitProject {
  kind?: never;
  bundleId?: never;
  sha256?: never;
  fileCount?: never;
  totalBytes?: never;
  repositoryUrl: string;
  reference: string;
  commit: string;
  subdirectory: string;
}

/** Empty bundles prepare the environment; application files are required only at start. */
export interface ServiceFilesProject {
  kind: "files";
  bundleId: string;
  sha256: string;
  fileCount: number;
  totalBytes: number;
  subdirectory: ".";
  repositoryUrl?: never;
  reference?: never;
  commit?: never;
}

/** Installation recipe. Incoming bindings require a separate capability; secrets travel separately. */
export interface ServiceInstallPayloadV2 {
  formatVersion: 2;
  serviceId: string;
  jobId: string;
  nodeId: string;
  egg: { id: string; key: string; version: string };
  runtime: { image: string };
  resources: { memoryMb: number; cpuPercent: number; diskMb: number };
  catalog: ServiceInstallCatalog;
  project:
    | ServiceGitProject
    | ServiceFilesProject
    | ServiceMinecraftProject
    | import("./minecraft/minecraft-proxy.types").ServiceMinecraftProxyProject
    | import("./games/native-archive/native-archive-recipes").ServiceNativeArchiveProject
    | ServiceSteamProject
    | import("./games/hytale.types").ServiceHytaleProject;
  diskPolicy: "MONITORED_STOP";
  variables: { key: string; required: boolean }[];
  network?: import("../eggs/network/egg-network.types").ServicePortBinding[];
}

export interface ServiceMinecraftProject extends MinecraftServerArtifact {
  softwareArtifact?: import("./minecraft/minecraft-engine.types").MinecraftSoftwareArtifact;
  hostIp?: string;
  kind: "minecraft";
  subdirectory: ".";
  hostPort: number;
  eulaAccepted: true;
  repositoryUrl?: never;
  reference?: never;
  commit?: never;
  bundleId?: never;
  sha256?: never;
  fileCount?: never;
  totalBytes?: never;
}
