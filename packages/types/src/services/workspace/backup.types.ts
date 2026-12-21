export interface ServiceBackup {
  provider?: ServiceBackupProvider;
  format?: "tar" | "tar.gz";
  logicalBytes?: number;
  addedBytes?: number;
  pendingDeletion?: boolean;
  id: string;
  createdAt: string;
  bytes: number;
  sha256: string;
  files: number;
  skipped: number;
  safety: boolean;
  scope?: string;
}

export type ServiceBackupProvider = "archive" | "restic";

export interface ServiceBackupStorage {
  defaultProvider: ServiceBackupProvider;
  availableProviders: ServiceBackupProvider[];
  logicalBytes: number;
  storedBytes: number;
  repositoryBytes: number;
  exportBytes: number;
  measuredAt: string;
}

export interface ServiceBackupList {
  backups: ServiceBackup[];
  limit: number;
  // Optional for compatibility with agents that only implement archive backups.
  storage?: ServiceBackupStorage;
}
