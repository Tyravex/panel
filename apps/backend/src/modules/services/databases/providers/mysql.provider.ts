import { createConnection, type Connection } from 'mysql2/promise';
import {
  databaseIdentifier,
  type DatabaseHostConnection,
  type DatabaseGrant,
  type DatabaseProvider,
} from './database-provider';
export class MysqlDatabaseProvider implements DatabaseProvider {
  private query(client: Connection, sql: string, values: unknown[] = []) {
    return client.query({ sql, timeout: 15000 }, values);
  }
  private async connection<T>(
    host: DatabaseHostConnection,
    action: (client: Connection) => Promise<T>,
  ): Promise<T> {
    const client = await createConnection({
      host: host.hostname,
      port: host.port,
      user: host.username,
      password: host.password,
      ssl: host.tls ? { rejectUnauthorized: true } : undefined,
      serverPublicKey: host.serverPublicKey,
      connectTimeout: 10000,
      multipleStatements: false,
      enableKeepAlive: false,
    });
    try {
      return await action(client);
    } finally {
      await client.end();
    }
  }
  async test(host: DatabaseHostConnection) {
    await this.connection(host, async (client) => {
      await this.query(client, 'SELECT 1');
    });
  }
  async createDatabase(host: DatabaseHostConnection, database: string) {
    await this.connection(host, async (client) => {
      await this.query(
        client,
        `CREATE DATABASE \`${databaseIdentifier(database, 'database')}\` CHARACTER SET utf8mb4`,
      );
    });
  }
  async dropDatabase(
    host: DatabaseHostConnection,
    database: string,
    usernames: string[],
  ) {
    await this.connection(host, async (client) => {
      await this.query(
        client,
        `DROP DATABASE IF EXISTS \`${databaseIdentifier(database, 'database')}\``,
      );
      for (const user of usernames)
        await this.query(client, 'DROP USER IF EXISTS ?@?', [
          databaseIdentifier(user, 'user'),
          '%',
        ]);
    });
  }
  async createUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
    password: string,
    grant: DatabaseGrant,
  ) {
    await this.connection(host, async (client) => {
      const user = databaseIdentifier(username, 'user');
      const name = databaseIdentifier(database, 'database');
      await this.query(client, 'CREATE USER ?@? IDENTIFIED BY ?', [
        user,
        '%',
        password,
      ]);
      const privileges =
        grant === 'read'
          ? 'SELECT, SHOW VIEW'
          : grant === 'readwrite'
            ? 'SELECT, SHOW VIEW, INSERT, UPDATE, DELETE'
            : 'ALL PRIVILEGES';
      await this.query(client, `GRANT ${privileges} ON \`${name}\`.* TO ?@?`, [
        user,
        '%',
      ]);
    });
  }
  async resetPassword(
    host: DatabaseHostConnection,
    _database: string,
    username: string,
    password: string,
  ) {
    await this.connection(host, async (client) => {
      await this.query(client, 'ALTER USER ?@? IDENTIFIED BY ?', [
        databaseIdentifier(username, 'user'),
        '%',
        password,
      ]);
    });
  }
  async dropUser(
    host: DatabaseHostConnection,
    _database: string,
    username: string,
  ) {
    await this.connection(host, async (client) => {
      await this.query(client, 'DROP USER IF EXISTS ?@?', [
        databaseIdentifier(username, 'user'),
        '%',
      ]);
    });
  }
}
