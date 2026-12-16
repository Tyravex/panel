export type ServiceInstallJobStatus =
  | "PENDING"
  | "DISPATCHING"
  | "QUEUED"
  | "RUNNING";

export interface ActiveServiceInstallJob {
  outcomeUnknown?: boolean;
  canReconcile?: boolean;
  id: string;
  type: "INSTALL" | "START" | "STOP" | "RESTART";
  status: ServiceInstallJobStatus;
  progress: number;
  createdAt: string;
}

export type ServicePowerAction = "START" | "STOP" | "RESTART" | "KILL";
