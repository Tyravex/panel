import type { NetworkProtocol } from "../../network";

export interface EggNetworkPort {
  name: string;
  protocol: NetworkProtocol;
  containerPort: number;
  hostOffset: number;
  purpose: "game" | "query" | "http" | "admin";
}

/** The first port is primary. A group is allocated and released atomically. */
export interface EggNetwork {
  mode: "none" | "optional" | "required";
  /** Managed native games bind the allocated host port inside the container as well. */
  portMapping?: "identity";
  /** Applied to the primary allocation, before expanding auxiliary offsets. */
  primaryPortRange?: { minimum: number; maximum: number };
  ports: EggNetworkPort[];
  dns: { mode: "none" | "address" | "srv"; service?: string };
}

export interface ServicePortBinding {
  hostIp?: string;
  name: string;
  protocol: NetworkProtocol;
  containerPort: number;
  hostPort: number;
}
