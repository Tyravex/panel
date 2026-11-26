export interface BackupReadiness {
  keyReady: boolean;
  toolSource: string | null;
  ready: boolean;
  maxBytes: number;
}
export interface MailReadiness {
  enabled: boolean;
  credentialsReady: boolean;
  publicUrlReady: boolean;
  ready: boolean;
}
export interface SystemTaskSummary {
  id: string;
  kind: string;
  source?: "manual" | "automatic";
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  result: {
    bytes?: number;
    sha256?: string;
    deleted?: boolean;
    verified?: boolean;
    delivered?: boolean;
  } | null;
  errorCode: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export interface BackupStorageUsage {
  usedBytes: number;
  limitBytes: number | null;
  manualCount: number;
  automaticCount: number;
  manualLimit: number;
  automaticLimit: number;
}
export interface SystemDiagnostics {
  measuredAt: string;
  health: { database: { status: string }; cache: { status: string } };
  process: {
    nodeVersion: string;
    uptimeSeconds: number;
    memoryBytes: number;
    production: boolean;
  };
  disk: { availableBytes: string; totalBytes: string } | null;
  prerequisites: {
    securityKeyReady: boolean;
    agentCertificateExpiresAt: string | null;
    publicUrlConfigured: boolean;
    loginProtectionReady: boolean;
  };
  backups: BackupReadiness;
  mail: MailReadiness;
  nodes: {
    total: number;
    items: {
      id: string;
      name: string;
      connected: boolean;
      capabilities: string[];
      compatibility: Record<string, { supported: boolean; missing: string[] }>;
    }[];
  };
  plugins: { id: string; version: string; status: string }[];
  queue: { status: string; _count: { _all: number } }[];
}
