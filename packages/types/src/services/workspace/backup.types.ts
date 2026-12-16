export interface ServiceBackup {
  id: string;
  createdAt: string;
  bytes: number;
  sha256: string;
  files: number;
  skipped: number;
  safety: boolean;
  scope?: string;
}
