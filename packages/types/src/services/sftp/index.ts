export interface ServiceSftpCredential {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  writable: boolean;
  secrets: boolean;
}
export interface ServiceSftpView {
  available: boolean;
  enabled: boolean;
  canWrite: boolean;
  canSecrets: boolean;
  host: string | null;
  port: number | null;
  hostKeyFingerprint: string | null;
  credentials: ServiceSftpCredential[];
}
export interface IssuedServiceSftpCredential {
  credential: ServiceSftpCredential;
  username: string;
  password: string;
}
