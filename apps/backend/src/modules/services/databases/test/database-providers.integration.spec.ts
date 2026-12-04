import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import { createConnection } from 'mysql2/promise';
import { MongoClient } from 'mongodb';
import * as os from 'node:os';
import { DatabaseProvidersService } from '../providers/database-providers.service';
import type {
  DatabaseEngine,
  DatabaseHostConnection,
} from '../providers/database-provider';

if (
  process.env.TYRAVEX_PROVIDER_TESTS_ACTIVE !== '1' ||
  !process.env.TEST_DATABASE_HOSTS_JSON
)
  throw new Error('Use the disposable database provider runner.');
const hosts = JSON.parse(process.env.TEST_DATABASE_HOSTS_JSON) as Record<
  DatabaseEngine,
  DatabaseHostConnection
>;
for (const host of Object.values(hosts))
  if (
    host.hostname !== '127.0.0.1' ||
    host.port < 1024 ||
    host.username !==
      (host.engine === 'mongodb' || host.engine === 'postgresql'
        ? 'tyravex_test'
        : 'root')
  )
    throw new Error('Refusing non-disposable provider host.');
const suffix = () => randomBytes(12).toString('hex');
describe.each(['postgresql', 'mysql', 'mariadb', 'mongodb'] as const)(
  'Real %s database provider',
  (engine) => {
    jest.setTimeout(90000);
    const host = hosts[engine],
      provider = new DatabaseProvidersService().for(engine);
    const database = `txd_${suffix()}`,
      other = `txd_${suffix()}`;
    const users: string[] = [];
    async function asUser<T>(
      username: string,
      password: string,
      databaseName: string,
      action: (
        execute: (
          kind: 'read' | 'write' | 'create' | 'createAccount',
        ) => Promise<unknown>,
      ) => Promise<T>,
    ) {
      if (engine === 'postgresql') {
        const client = new Client({
          host: host.hostname,
          port: host.port,
          user: username,
          password,
          database: databaseName,
          connectionTimeoutMillis: 3000,
        });
        try {
          await client.connect();
          return await action((kind) =>
            client.query(
              kind === 'createAccount'
                ? 'CREATE ROLE unmanaged_test_account LOGIN'
                : kind === 'read'
                  ? 'SELECT * FROM probe'
                  : kind === 'write'
                    ? 'INSERT INTO probe VALUES (2)'
                    : 'CREATE TABLE user_created (id int)',
            ),
          );
        } finally {
          await client.end().catch(() => undefined);
        }
      }
      if (engine === 'mysql' || engine === 'mariadb') {
        const client = await createConnection({
          host: host.hostname,
          port: host.port,
          user: username,
          password,
          database: databaseName,
          serverPublicKey: host.serverPublicKey,
          connectTimeout: 3000,
        });
        try {
          return await action((kind) =>
            client.query(
              kind === 'createAccount'
                ? "CREATE USER 'unmanaged_test_account'@'%' IDENTIFIED BY 'test-only'"
                : kind === 'read'
                  ? 'SELECT * FROM probe'
                  : kind === 'write'
                    ? 'INSERT INTO probe VALUES (2)'
                    : 'CREATE TABLE user_created (id int)',
            ),
          );
        } finally {
          await client.end();
        }
      }
      const client = new MongoClient(
        `mongodb://${host.hostname}:${host.port}`,
        {
          runtimeAdapters: { os },
          auth: { username, password },
          authSource: database,
          serverSelectionTimeoutMS: 3000,
        },
      );
      try {
        await client.connect();
        return await action((kind) =>
          kind === 'createAccount'
            ? client.db(databaseName).command({
                createUser: 'unmanaged_test_account',
                pwd: 'test-only',
                roles: [],
              })
            : kind === 'read'
              ? client.db(databaseName).collection('probe').find({}).toArray()
              : kind === 'write'
                ? client
                    .db(databaseName)
                    .collection('probe')
                    .insertOne({ id: 2 })
                : client.db(databaseName).createCollection('user_created'),
        );
      } finally {
        await client.close();
      }
    }
    beforeAll(async () => {
      await provider.test(host);
      await provider.createDatabase(host, database);
      await provider.createDatabase(host, other);
      if (engine === 'postgresql') {
        const client = new Client({
          host: host.hostname,
          port: host.port,
          user: host.username,
          password: host.password,
          database,
        });
        try {
          await client.connect();
          await client.query('CREATE TABLE probe (id int)');
          await client.query('INSERT INTO probe VALUES (1)');
        } finally {
          await client.end();
        }
      } else if (engine === 'mysql' || engine === 'mariadb') {
        const client = await createConnection({
          host: host.hostname,
          port: host.port,
          user: host.username,
          password: host.password,
          database,
          serverPublicKey: host.serverPublicKey,
        });
        try {
          await client.query('CREATE TABLE probe (id int)');
          await client.query('INSERT INTO probe VALUES (1)');
        } finally {
          await client.end();
        }
      } else {
        const client = new MongoClient(
          `mongodb://${host.hostname}:${host.port}`,
          {
            runtimeAdapters: { os },
            auth: { username: host.username, password: host.password },
            authSource: 'admin',
          },
        );
        try {
          await client.connect();
          await client.db(database).collection('probe').insertOne({ id: 1 });
        } finally {
          await client.close();
        }
      }
    });
    afterAll(async () => {
      await provider.dropDatabase(host, database, users);
      await provider.dropDatabase(host, other, []);
    });
    it('enforces read-only grants and prevents crossing into a different database', async () => {
      const user = `txu_${suffix()}`,
        password = randomBytes(24).toString('base64url');
      users.push(user);
      await provider.createUser(host, database, user, password, 'read');
      await asUser(user, password, database, async (query) => {
        await expect(query('read')).resolves.toBeDefined();
        await expect(query('write')).rejects.toThrow();
        await expect(query('create')).rejects.toThrow();
      });
      await expect(
        asUser(user, password, other, (query) => query('read')),
      ).rejects.toThrow();
    });
    it('enforces read/write without database administration, rotates credentials and deletes accounts', async () => {
      const user = `txu_${suffix()}`,
        password = randomBytes(24).toString('base64url'),
        next = randomBytes(24).toString('base64url');
      users.push(user);
      await provider.createUser(host, database, user, password, 'readwrite');
      await asUser(user, password, database, async (query) => {
        await expect(query('write')).resolves.toBeDefined();
        if (engine !== 'mongodb')
          await expect(query('create')).rejects.toThrow();
      });
      await provider.resetPassword(host, database, user, next);
      await expect(
        asUser(user, password, database, (query) => query('read')),
      ).rejects.toThrow();
      await expect(
        asUser(user, next, database, (query) => query('read')),
      ).resolves.toBeDefined();
      await provider.dropUser(host, database, user);
      await expect(
        provider.dropUser(host, database, user),
      ).resolves.toBeUndefined();
      users.splice(users.indexOf(user), 1);
      await expect(
        asUser(user, next, database, (query) => query('read')),
      ).rejects.toThrow();
    });
    it('allows administration only within the assigned database', async () => {
      const user = `txu_${suffix()}`,
        password = randomBytes(24).toString('base64url');
      users.push(user);
      await provider.createUser(host, database, user, password, 'admin');
      await expect(
        asUser(user, password, database, (query) => query('create')),
      ).resolves.toBeDefined();
      await expect(
        asUser(user, password, other, (query) => query('create')),
      ).rejects.toThrow();
      await expect(
        asUser(user, password, database, (query) => query('createAccount')),
      ).rejects.toThrow();
    });
    it('can clean up a reservation whose database account was never created', async () => {
      await expect(
        provider.dropUser(host, database, `txu_${suffix()}`),
      ).resolves.toBeUndefined();
    });
  },
);
