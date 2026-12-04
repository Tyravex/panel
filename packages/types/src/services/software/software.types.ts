export type ServiceSoftwareFamily =
  | "minecraft"
  | "steam"
  | "nodejs"
  | "python"
  | "other";
export type MinecraftEngine =
  | "vanilla"
  | "paper"
  | "spigot"
  | "purpur"
  | "fabric"
  | "forge"
  | "neoforge"
  | "custom";
export type SoftwareManagement = "MANAGED" | "CUSTOM";
export type SoftwareAction =
  | "CHANGE"
  | "REINSTALL"
  | "RESET"
  | "RESTORE"
  | "ADOPT";
export type SoftwareOperationStatus =
  | "PREPARED"
  | "EXECUTING"
  | "COMPLETED"
  | "FAILED"
  | "UNKNOWN"
  | "CANCELLED";

/** Presentation identity is independent of authorization and installation provenance. */
export interface ServiceSoftwareIdentity {
  family: ServiceSoftwareFamily;
  engine: string;
  gameVersion?: string | null;
  engineVersion?: string | null;
  javaMajor?: number | null;
  management: SoftwareManagement;
  detectedEngine?: string | null;
  detectedVersion?: string | null;
  detectedAt?: string | null;
  detection: "CONFIGURED" | "DETECTED" | "DECLARED" | "UNKNOWN";
}

export interface SoftwareSelection {
  eggId: string;
  engine: string;
  gameVersion?: string;
  engineVersion?: string;
  management: SoftwareManagement;
}
export interface SoftwareEngineOption {
  id: string;
  name: string;
  family: ServiceSoftwareFamily;
  extensions: ("mods" | "plugins")[];
  available: boolean;
  reason?: string;
  eggIds: string[];
}
export interface SoftwareOperationSummary {
  id: string;
  action: SoftwareAction;
  status: SoftwareOperationStatus;
  phase: string;
  progress: number;
  createdAt: string;
  finishedAt: string | null;
  errorCode: string | null;
  backupId: string | null;
  target: SoftwareSelection;
}
export interface ServiceSoftwareView {
  serviceId: string;
  serviceName: string;
  expectedUpdatedAt: string;
  installed: boolean;
  identity: ServiceSoftwareIdentity;
  egg: { id: string; name: string; key: string; version: string } | null;
  engines: SoftwareEngineOption[];
  eggs: {
    id: string;
    key: string;
    name: string;
    version: string;
    engine: string;
  }[];
  agentReady: boolean;
  storageReady: boolean;
  canManage: boolean;
  canReset: boolean;
  active: SoftwareOperationSummary | null;
  history: SoftwareOperationSummary[];
}
export interface PreviewSoftwareChange {
  expectedUpdatedAt: string;
  action: SoftwareAction;
  target: SoftwareSelection;
  startAfter: boolean;
  restoreOperationId?: string;
}
export interface SoftwareChangePreview {
  id: string;
  expiresAt: string;
  action: SoftwareAction;
  target: SoftwareSelection;
  startAfter: boolean;
  keepsData: boolean;
  backupRequired: boolean;
  estimatedBackupBytes: number | null;
  download?: {
    url: string;
    checksum: string | null;
    bytes: number | null;
    javaMajor: number;
  };
  warnings: string[];
  replaces: string[];
  preserves: string[];
}
