import type { NodeDomainEndpointInput } from "../domains/domain.types";
import type { NetworkProtocol } from "./network.types";

export interface NetworkPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface AdminNetworkNode {
  addresses?: import("./address.types").NodeAddressView[];
  id: string;
  name: string;
  connectionHost: string | null;
  endpoint: NodeDomainEndpointInput | null;
  pools: number;
  primaryPorts: number;
  reservations: number;
}
export interface AdminNetworkPool {
  addressId?: string | null;
  addressName?: string;
  bindIp?: string;
  id: string;
  node: { id: string; name: string; connectionHost: string | null };
  protocol: NetworkProtocol;
  startPort: number;
  endPort: number;
  label: string;
  isEnabled: boolean;
  usedPorts: number;
  unavailablePorts?: number;
  excludedPorts?: number;
}
