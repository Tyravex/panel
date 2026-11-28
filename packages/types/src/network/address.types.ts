export interface NodeAddressInput {
  name: string;
  host: string;
  alias: string | null;
  /** An empty value publishes on all interfaces, preserving legacy behavior. */
  bindIp: string | null;
  ipv4: string | null;
  ipv6: string | null;
  isEnabled: boolean;
  isDefault: boolean;
}

export interface NodeAddressView extends Omit<NodeAddressInput, "bindIp"> {
  id: string;
  nodeId: string;
  bindIp: string;
  pools: number;
  allocations: number;
  reservations: number;
}

/** Public selection data never includes the node's Docker bind interface. */
export interface ServiceAddressOption {
  id: string;
  name: string;
  host: string;
  isDefault: boolean;
  isEnabled: boolean;
}
