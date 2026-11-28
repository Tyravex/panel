export type NetworkProtocol = "tcp" | "udp";
export type NodePortState = "ENABLED" | "DISABLED" | "REMOVED";
export interface NodePortPoolInput {
  addressId?: string;
  startPort: number;
  endPort: number;
  protocol: NetworkProtocol;
  label: string;
  isEnabled: boolean;
}
export interface NodePortPoolView extends NodePortPoolInput {
  id: string;
  bindIp?: string;
  exclusions?: { hostPort: number; state: "DISABLED" | "REMOVED" }[];
}
export interface NetworkPortView {
  addressId?: string | null;
  bindIp?: string;
  id: string;
  port: number;
  protocol: NetworkProtocol;
  serviceId: string | null;
  serviceName: string | null;
  label: string;
  published: boolean;
  primary: boolean;
}
export interface NodeNetworkView {
  addresses?: import("./address.types").NodeAddressView[];
  nodeId: string;
  nodeName: string;
  connectionHost: string | null;
  pools: NodePortPoolView[];
  allocations: NetworkPortView[];
  services: { id: string; name: string; installStatus: string }[];
}
export interface ServiceNetworkView {
  addressId?: string | null;
  addresses?: import("./address.types").ServiceAddressOption[];
  serviceId: string;
  connectionHost: string | null;
  addressScope: "LOCAL" | "LAN" | "PUBLIC" | null;
  requirements?: import("../eggs/network/egg-network.types").EggNetwork;
  blockers?: string[];
  editable?: boolean;
  expectedUpdatedAt?: string;
  inspection?: "confirmed" | "unavailable" | "not-installed";
  allocations: {
    port: number;
    protocol: NetworkProtocol;
    label: string;
    published: boolean;
    address: string | null;
    containerPort?: number;
    primary?: boolean;
    publication?: "RESERVED" | "CONFIRMED" | "MISMATCH" | "UNKNOWN";
  }[];
}

export interface ConfigureServiceNetwork {
  addressId?: string;
  expectedUpdatedAt: string;
  enabled: boolean;
  hostPort?: number;
}
