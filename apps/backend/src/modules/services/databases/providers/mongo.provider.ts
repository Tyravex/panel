import { MongoClient, MongoServerError } from 'mongodb';
import { isIP } from 'node:net';
import * as os from 'node:os';
import {
  databaseIdentifier,
  type DatabaseHostConnection,
  type DatabaseGrant,
  type DatabaseProvider,
} from './database-provider';
export class MongoDatabaseProvider implements DatabaseProvider {
  private async connection<T>(
    host: DatabaseHostConnection,
    action: (client: MongoClient) => Promise<T>,
  ): Promise<T> {
    const hostname =
      isIP(host.hostname) === 6 ? `[${host.hostname}]` : host.hostname;
    const client = new MongoClient(`mongodb://${hostname}:${host.port}`, {
      runtimeAdapters: { os },
      auth: { username: host.username, password: host.password },
      authSource: host.authDatabase || 'admin',
      tls: host.tls,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 15000,
      maxPoolSize: 1,
    });
    try {
      await client.connect();
      return await action(client);
    } finally {
      await client.close();
    }
  }
  async test(host: DatabaseHostConnection) {
    await this.connection(host, async (client) => {
      await client.db(host.authDatabase || 'admin').command({ ping: 1 });
    });
  }
  async createDatabase(host: DatabaseHostConnection, database: string) {
    await this.connection(host, async (client) => {
      await client
        .db(databaseIdentifier(database, 'database'))
        .createCollection('_tyravex');
    });
  }
  async dropDatabase(host: DatabaseHostConnection, database: string) {
    await this.connection(host, async (client) => {
      const db = client.db(databaseIdentifier(database, 'database'));
      await db.command({ dropAllUsersFromDatabase: 1 });
      await db.dropDatabase();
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
      const name = databaseIdentifier(database, 'database');
      await client.db(name).command({
        createUser: databaseIdentifier(username, 'user'),
        pwd: password,
        // dbOwner includes userAdmin and would let clients bypass the panel's account quota.
        roles:
          grant === 'admin'
            ? [
                { role: 'readWrite', db: name },
                { role: 'dbAdmin', db: name },
              ]
            : [{ role: grant === 'read' ? 'read' : 'readWrite', db: name }],
      });
    });
  }
  async resetPassword(
    host: DatabaseHostConnection,
    database: string,
    username: string,
    password: string,
  ) {
    await this.connection(host, async (client) => {
      await client.db(databaseIdentifier(database, 'database')).command({
        updateUser: databaseIdentifier(username, 'user'),
        pwd: password,
      });
    });
  }
  async dropUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
  ) {
    await this.connection(host, async (client) => {
      try {
        await client
          .db(databaseIdentifier(database, 'database'))
          .command({ dropUser: databaseIdentifier(username, 'user') });
      } catch (error) {
        if (!(error instanceof MongoServerError && error.code === 11))
          throw error;
      }
    });
  }
}
