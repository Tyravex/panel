import type {
  DatabaseEngine,
  DatabaseGrant,
} from './providers/database-provider';
export interface DatabaseHostRecord {
  id: string;
  name: string;
  engine: DatabaseEngine;
  hostname: string;
  port: number;
  tls: boolean;
  enabled: boolean;
  maxDatabases: number;
  credentialsEncrypted: string;
  databaseCount?: number;
}
export interface DatabaseRecord {
  id: string;
  serviceId: string;
  hostId: string;
  ownerId: number;
  name: string;
  databaseName: string;
  engine: DatabaseEngine;
  status: string;
  errorCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}
export interface DatabaseUserRecord {
  id: string;
  databaseId: string;
  username: string;
  grant: DatabaseGrant;
  status: string;
  credentialsEncrypted: string;
}
