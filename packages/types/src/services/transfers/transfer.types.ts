import type { ServicePortBinding } from "../../eggs/network/egg-network.types";

export const SERVICE_TRANSFER_CAPABILITY = "service.transfer.v1";
export type ServiceTransferStatus = "PREPARED" | "QUEUED" | "RUNNING" | "UNKNOWN" | "COMPLETED" | "FAILED" | "CANCELLED";
export type ServiceTransferPhase = "PREFLIGHT" | "RESERVING" | "STOPPING" | "EXPORTING" | "COPYING" | "VERIFYING" | "PREPARING" | "CUTOVER" | "ACTIVATING" | "COMPLETED" | "CANCELLING" | "CANCELLED" | "RECOVERY_REQUIRED";
export interface ServiceTransferPreviewInput {
  targetNodeId: string;
  targetAddressId?: string;
  targetPort?: number;
  copyBackups: boolean;
  expectedUpdatedAt: string;
}
/** Public projection deliberately omits runtime configuration, environment and archive chunks. */
export interface ServiceTransferSummary {
  id: string;
  serviceId: string;
  serviceName: string;
  sourceNodeId: string;
  targetNodeId: string;
  status: ServiceTransferStatus;
  phase: ServiceTransferPhase;
  sourcePorts: ServicePortBinding[];
  targetPorts: ServicePortBinding[];
  copyBackups: boolean;
  copiedBytes: number;
  totalBytes: number | null;
  cutoverAt: string | null;
  cancelRequested: boolean;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  finishedAt: string | null;
}
export interface ServiceTransferView {
  ready: boolean;
  active: ServiceTransferSummary | null;
  history: ServiceTransferSummary[];
  nodes: { id: string; name: string; connected: boolean; capable: boolean; addresses: { id: string; host: string; alias: string | null }[] }[];
}
