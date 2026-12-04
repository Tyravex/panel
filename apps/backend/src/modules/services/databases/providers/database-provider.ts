export type DatabaseGrant = 'read' | 'readwrite' | 'admin';
export type DatabaseEngine = 'postgresql' | 'mysql' | 'mariadb' | 'mongodb';
export interface DatabaseHostConnection {
  engine: DatabaseEngine;
  hostname: string;
  port: number;
  tls: boolean;
  username: string;
  password: string;
  authDatabase?: string;
  serverPublicKey?: string;
}
export interface DatabaseProvider {
  test(host: DatabaseHostConnection): Promise<void>;
  createDatabase(host: DatabaseHostConnection, database: string): Promise<void>;
  dropDatabase(
    host: DatabaseHostConnection,
    database: string,
    usernames: string[],
  ): Promise<void>;
  createUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
    password: string,
    grant: DatabaseGrant,
  ): Promise<void>;
  resetPassword(
    host: DatabaseHostConnection,
    database: string,
    username: string,
    password: string,
  ): Promise<void>;
  dropUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
  ): Promise<void>;
}
export function databaseIdentifier(value: string, kind: 'database' | 'user') {
  if (
    !(kind === 'database' ? /^txd_[a-f0-9]{24}$/ : /^txu_[a-f0-9]{24}$/).test(
      value,
    )
  )
    throw new Error('DATABASE_IDENTIFIER_INVALID');
  return value;
}
