import type { MinecraftVersion } from "./minecraft.types";
export interface MinecraftServiceConfiguration {
  serviceId: string;
  editable: boolean;
  expectedUpdatedAt: string;
  versions: MinecraftVersion[];
  portOptions?: { pooled: boolean; available: number[] };
  configuration: {
    version: string;
    javaMajor: number;
    hostPort: number;
    eulaAcceptedAt: string;
  } | null;
}
export interface SaveMinecraftConfiguration {
  expectedUpdatedAt: string;
  version: string;
  hostPort: number;
  eulaAccepted: true;
}
