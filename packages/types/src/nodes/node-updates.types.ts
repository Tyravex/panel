export type AgentUpdateChannel = "stable" | "testing";
export type AgentUpdatePhase =
  | "QUEUED"
  | "DOWNLOADING"
  | "VERIFYING"
  | "INSTALLING"
  | "RESTARTING"
  | "HEALTH_CHECK"
  | "COMPLETED"
  | "ROLLING_BACK"
  | "ROLLED_BACK"
  | "FAILED";
export interface AgentRelease {
  version: string;
  tag: string;
  url: string;
  publishedAt: string;
  notes: string;
  signedPackage: boolean;
}
export interface AgentUpdateOperation {
  id: string;
  nodeId: string;
  version: string;
  previousVersion: string;
  status:
    "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "UNKNOWN" | "CANCELLED";
  phase: AgentUpdatePhase;
  progress: number;
  errorCode: string | null;
  events: { phase: AgentUpdatePhase; at: string; progress: number }[];
  createdAt: string;
  finishedAt: string | null;
}
export interface NodeAgentUpdates {
  nodeId: string;
  currentVersion: string | null;
  connected: boolean;
  platform: string | null;
  workerConnected: boolean;
  channel: AgentUpdateChannel;
  automaticChecks: boolean;
  notifyUpdates: boolean;
  latest: AgentRelease | null;
  checkedAt: string | null;
  error: string | null;
  updateAvailable: boolean;
  operations: AgentUpdateOperation[];
}
export interface AgentUpdatePlan {
  nodeId: string;
  version: string;
  previousVersion: string;
  expiresAt: string;
  token: string;
  platform: string;
  releaseUrl: string;
}

/** Lightweight, paginated inventory; full history is loaded only for a selected node. */
export interface AgentUpdateInventoryRow {
  id: string;
  name: string;
  currentVersion: string | null;
  latestVersion: string | null;
  connected: boolean;
  workerConnected: boolean;
  channel: AgentUpdateChannel;
  updateAvailable: boolean;
  operation: AgentUpdateOperation | null;
}
export interface AgentUpdateInventory {
  items: AgentUpdateInventoryRow[];
  total: number;
  page: number;
  pageSize: number;
  releaseError: boolean;
}
