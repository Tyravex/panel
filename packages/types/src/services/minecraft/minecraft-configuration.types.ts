import type { MinecraftVersion } from "./minecraft.types";
export interface MinecraftServiceConfiguration {
  networkAllocated?: boolean;
  allocatedPort?: number | null;
  addressId?: string | null;
  addresses?: import("../../network").ServiceAddressOption[];
  engine?: import("./minecraft-engine.types").MinecraftInstallEngine;
  engineVersion?: string;
  serviceId: string;
  editable: boolean;
  expectedUpdatedAt: string;
  versions: MinecraftVersion[];
  portOptions?: { pooled: boolean; available: number[] };
  configuration: {
    version: string;
    javaMajor: number;
    hostPort?: number;
    eulaAcceptedAt: string;
  } | null;
}
export interface SaveMinecraftConfiguration {
  engineVersion?: string;
  addressId?: string;
  expectedUpdatedAt: string;
  version: string;
  hostPort?: number;
  eulaAccepted: true;
}
