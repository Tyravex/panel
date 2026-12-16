export const ACCOUNT_API_SCOPES = [
  "services:read",
  "resources:read",
  "power:start",
  "power:stop",
  "power:restart",
] as const;
export type AccountApiScope = (typeof ACCOUNT_API_SCOPES)[number];
export interface AccountApiKey {
  id: string;
  label: string;
  prefix: string;
  scopes: AccountApiScope[];
  serviceIds: string[];
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}
export interface AccountSshKey {
  id: string;
  label: string;
  publicKey: string;
  fingerprint: string;
  createdAt: string;
  lastUsedAt: string | null;
}
export interface AccountCredentialList<T> {
  available: boolean;
  items: T[];
}
export interface AccountEmailStatus {
  verified: boolean;
  mailReady: boolean;
  publicUrlReady: boolean;
  changeAvailable: boolean;
  pending: { id: string; email: string; expiresAt: string } | null;
}
export interface AccountActivityRecord {
  id: string;
  action: string;
  createdAt: string;
  ipAddress: string | null;
  userAgent: string | null;
}
export interface AccountActivityPage {
  items: AccountActivityRecord[];
  hasMore: boolean;
}

export interface ServiceChoice {
  id: string;
  name: string;
  permissions: string[];
}

export interface CredentialInput {
  label: string;
  confirmationPassword: string;
  code?: string;
  publicKey?: string;
  scopes?: AccountApiScope[];
  serviceIds?: string[];
  expiresAt?: string;
}
