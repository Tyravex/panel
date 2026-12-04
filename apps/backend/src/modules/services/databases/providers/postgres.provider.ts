import { Client } from 'pg';
import {
  databaseIdentifier,
  type DatabaseHostConnection,
  type DatabaseGrant,
  type DatabaseProvider,
} from './database-provider';

export class PostgresDatabaseProvider implements DatabaseProvider {
  private async connection<T>(
    host: DatabaseHostConnection,
    database: string,
    action: (client: Client) => Promise<T>,
  ): Promise<T> {
    const client = new Client({
      host: host.hostname,
      port: host.port,
      user: host.username,
      password: host.password,
      database,
      ssl: host.tls ? { rejectUnauthorized: true } : false,
      connectionTimeoutMillis: 10000,
      query_timeout: 15000,
      statement_timeout: 15000,
    });
    try {
      await client.connect();
      return await action(client);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
  async test(host: DatabaseHostConnection) {
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        const result = await client.query<{ capable: boolean }>(
          'SELECT rolcreatedb AND rolcreaterole AS capable FROM pg_roles WHERE rolname = current_user',
        );
        if (!result.rows[0]?.capable)
          throw new Error('DATABASE_HOST_PRIVILEGES_REQUIRED');
      },
    );
  }
  async createDatabase(host: DatabaseHostConnection, database: string) {
    const name = databaseIdentifier(database, 'database');
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        await client.query(`CREATE DATABASE "${name}"`);
        await client.query(`REVOKE ALL ON DATABASE "${name}" FROM PUBLIC`);
        await client.query(`CREATE ROLE "${name}_ro" NOLOGIN`);
        await client.query(`CREATE ROLE "${name}_rw" NOLOGIN`);
        await client.query(
          `GRANT CONNECT ON DATABASE "${name}" TO "${name}_ro", "${name}_rw"`,
        );
      },
    );
    await this.connection(host, name, async (client) => {
      await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
      await client.query(
        `GRANT USAGE ON SCHEMA public TO "${name}_ro", "${name}_rw"`,
      );
      await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO "${name}_ro"`,
      );
      await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${name}_rw"`,
      );
      await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${name}_rw"`,
      );
    });
  }
  async dropDatabase(
    host: DatabaseHostConnection,
    database: string,
    usernames: string[],
  ) {
    const name = databaseIdentifier(database, 'database');
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
        for (const raw of usernames)
          await client.query(
            `DROP ROLE IF EXISTS "${databaseIdentifier(raw, 'user')}"`,
          );
        await client.query(`DROP ROLE IF EXISTS "${name}_ro", "${name}_rw"`);
      },
    );
  }
  async createUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
    password: string,
    grant: DatabaseGrant,
  ) {
    const name = databaseIdentifier(database, 'database');
    const user = databaseIdentifier(username, 'user');
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        // quote_literal is parameterized; passwords never become application-built SQL.
        const literal = await client.query<{ value: string }>(
          'SELECT quote_literal($1) AS value',
          [password],
        );
        await client.query(
          `CREATE ROLE "${user}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT PASSWORD ${literal.rows[0].value}`,
        );
        await client.query(
          `GRANT "${name}_${grant === 'read' ? 'ro' : 'rw'}" TO "${user}"`,
        );
        await client.query(
          `GRANT CONNECT${grant === 'admin' ? ', CREATE, TEMPORARY' : ''} ON DATABASE "${name}" TO "${user}"`,
        );
      },
    );
    await this.connection(host, name, async (client) => {
      const privileges =
        grant === 'read'
          ? 'SELECT'
          : grant === 'readwrite'
            ? 'SELECT, INSERT, UPDATE, DELETE'
            : 'ALL';
      await client.query(
        `GRANT USAGE${grant === 'admin' ? ', CREATE' : ''} ON SCHEMA public TO "${user}"`,
      );
      await client.query(
        `GRANT ${privileges} ON ALL TABLES IN SCHEMA public TO "${user}"`,
      );
      await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ${privileges} ON TABLES TO "${user}"`,
      );
      if (grant !== 'read') {
        await client.query(
          `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${user}"`,
        );
        await client.query(
          `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${user}"`,
        );
      }
      if (grant === 'admin') {
        await client.query(
          `ALTER DEFAULT PRIVILEGES FOR ROLE "${user}" IN SCHEMA public GRANT SELECT ON TABLES TO "${name}_ro"`,
        );
        await client.query(
          `ALTER DEFAULT PRIVILEGES FOR ROLE "${user}" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${name}_rw"`,
        );
        await client.query(
          `ALTER DEFAULT PRIVILEGES FOR ROLE "${user}" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${name}_rw"`,
        );
      }
    });
  }
  async resetPassword(
    host: DatabaseHostConnection,
    _database: string,
    username: string,
    password: string,
  ) {
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        const literal = await client.query<{ value: string }>(
          'SELECT quote_literal($1) AS value',
          [password],
        );
        await client.query(
          `ALTER ROLE "${databaseIdentifier(username, 'user')}" PASSWORD ${literal.rows[0].value}`,
        );
      },
    );
  }
  async dropUser(
    host: DatabaseHostConnection,
    database: string,
    username: string,
  ) {
    const user = databaseIdentifier(username, 'user');
    const name = databaseIdentifier(database, 'database');
    const state = await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        const result = await client.query<{
          roleExists: boolean;
          databaseExists: boolean;
        }>(
          'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=$1) AS "roleExists", EXISTS (SELECT 1 FROM pg_database WHERE datname=$2) AS "databaseExists"',
          [user, name],
        );
        return result.rows[0];
      },
    );
    if (!state.roleExists) return;
    if (state.databaseExists)
      await this.connection(host, name, async (client) => {
        await client.query(`REASSIGN OWNED BY "${user}" TO CURRENT_USER`);
        await client.query(`DROP OWNED BY "${user}"`);
      });
    await this.connection(
      host,
      host.authDatabase || 'postgres',
      async (client) => {
        await client.query(`DROP ROLE IF EXISTS "${user}"`);
      },
    );
  }
}
