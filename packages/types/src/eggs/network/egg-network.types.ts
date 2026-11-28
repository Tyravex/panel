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
