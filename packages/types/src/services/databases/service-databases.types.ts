export const SERVICE_DATABASE_ENGINES = [
  "postgresql",
  "mysql",
  "mariadb",
  "mongodb",
] as const;
export type ServiceDatabaseEngine = (typeof SERVICE_DATABASE_ENGINES)[number];
export type ServiceDatabaseGrant = "read" | "readwrite" | "admin";
export interface ServiceDatabaseHostSummary {
  id: string;
  name: string;
  engine: ServiceDatabaseEngine;
  hostname: string;
  port: number;
  tls: boolean;
  enabled: boolean;
  maxDatabases: number;
  databaseCount: number;
}
/** Administrative edit metadata. Passwords and encrypted credential blobs are never returned. */
export interface AdminDatabaseHostDetails extends ServiceDatabaseHostSummary {
  username: string;
  authDatabase?: string;
  serverPublicKey?: string;
  hasPassword: boolean;
}
export interface DatabaseHostConfiguration {
  name: string;
  engine: ServiceDatabaseEngine;
  hostname: string;
  port: number;
  tls: boolean;
  enabled: boolean;
  maxDatabases: number;
  username: string;
  password?: string;
  authDatabase?: string;
  serverPublicKey?: string;
}
export interface ServiceDatabasePolicy {
  databaseLimit: number;
  userLimit: number;
  allowedEngines: ServiceDatabaseEngine[];
}
export interface ServiceDatabaseUserSummary {
  id: string;
  username: string;
  grant: ServiceDatabaseGrant;
  status: string;
  hasCredentials: boolean;
}
export interface ServiceDatabaseSummary {
  tls?: boolean;
  lastBackupAt?: string | null;
  id: string;
  serviceId: string;
  name: string;
  databaseName: string;
  engine: ServiceDatabaseEngine;
  hostId: string;
  hostname: string;
  port: number;
  status: "PROVISIONING" | "ACTIVE" | "DELETING" | "FAILED";
  errorCode?: string;
  users: ServiceDatabaseUserSummary[];
  createdAt: string;
}
export interface ServiceDatabaseOverview {
  state: "ready" | "migration-required";
  policy: ServiceDatabasePolicy;
  databases: ServiceDatabaseSummary[];
  hosts: ServiceDatabaseHostSummary[];
  diskQuotaEnforced: false;
}
