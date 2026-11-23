export type NetworkProtocol = "tcp" | "udp";
export interface NodePortPoolInput {
  startPort: number;
  endPort: number;
  protocol: NetworkProtocol;
  label: string;
  isEnabled: boolean;
}
export interface NodePortPoolView extends NodePortPoolInput {
  id: string;
}
export interface NetworkPortView {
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
  nodeId: string;
  nodeName: string;
  connectionHost: string | null;
  pools: NodePortPoolView[];
  allocations: NetworkPortView[];
  services: { id: string; name: string; installStatus: string }[];
}
export interface ServiceNetworkView {
  serviceId: string;
  connectionHost: string | null;
  addressScope: "LOCAL" | "LAN" | "PUBLIC" | null;
  allocations: {
    port: number;
    protocol: NetworkProtocol;
    label: string;
    published: boolean;
    address: string | null;
  }[];
}
