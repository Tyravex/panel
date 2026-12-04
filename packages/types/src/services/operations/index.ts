export type ServiceDesiredState = "RUNNING" | "STOPPED";
export const SERVICE_OPERATIONS_CAPABILITY = "service.operations.v1";
export type ServiceRuntimeEventKind =
  | "STARTED"
  | "STOPPED"
  | "CRASHED"
  | "OOM_KILLED"
  | "START_FAILED"
  | "RESTART_SCHEDULED"
  | "RESTART_EXHAUSTED"
  | "RESTART_BLOCKED";
export interface ServiceRestartPolicy {
  serviceId: string;
  enabled: boolean;
  desiredState: ServiceDesiredState;
  maxAttempts: number;
  initialDelaySeconds: number;
  maxDelaySeconds: number;
  resetAfterSeconds: number;
  version: number;
}
export interface ServiceRuntimeEvent {
  id: string;
  serviceId: string;
  kind: ServiceRuntimeEventKind;
  occurredAt: string;
  exitCode: number | null;
  oomKilled: boolean;
  manual: boolean;
  attempt: number;
  code: string | null;
}
export interface ServiceOperationsView {
  available: boolean;
  agentReady: boolean;
  canManage: boolean;
  policy: ServiceRestartPolicy;
  events: ServiceRuntimeEvent[];
  nextCursor: string | null;
}
