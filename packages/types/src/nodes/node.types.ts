export type NodeStatus = "ONLINE" | "OFFLINE" | "MAINTENANCE";

export interface NodeAgentCapabilities {
  connected: boolean;
  capabilities: string[];
}

export interface NodeRecord {
  id: string;
  name: string;
  status: NodeStatus;
  regionId: string | null;
  locationId: string | null;
  manualAllocationEnabled: boolean;
  automaticAllocationEnabled: boolean;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateNodeRequest {
  name?: string;
  regionId?: string | null;
  locationId?: string | null;
  manualAllocationEnabled?: boolean;
  automaticAllocationEnabled?: boolean;
}

export interface NodeCredentials {
  id: string;
  name: string;
  token: string;
}
