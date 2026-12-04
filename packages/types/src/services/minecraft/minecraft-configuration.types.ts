import type { MinecraftVersion } from "./minecraft.types";
export interface MinecraftServiceConfiguration {
  networkAllocated?: boolean;
  allocatedPort?: number | null;
  addressId?: string | null;
  addresses?: import("../../network").ServiceAddressOption[];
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
  addressId?: string;
  expectedUpdatedAt: string;
  version: string;
  hostPort?: number;
  eulaAccepted: true;
}
