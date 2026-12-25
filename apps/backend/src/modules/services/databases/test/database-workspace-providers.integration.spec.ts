import { randomBytes, randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { Client } from 'pg';
import { createConnection } from 'mysql2/promise';
import { MongoClient } from 'mongodb';
import * as os from 'node:os';
import { DatabaseProvidersService } from '../providers/database-providers.service';
import type {
  DatabaseEngine,
  DatabaseHostConnection,
} from '../providers/database-provider';
import {
  DatabaseBrowser,
  type DatabaseTenant,
} from '../browser/database-browser';
import { DatabaseNativeTools } from '../backups/database-native-tools';
import { DatabaseArchiveStore } from '../backups/database-archive.store';

if (
  process.env.TYRAVEX_PROVIDER_TESTS_ACTIVE !== '1' ||
  !process.env.TEST_DATABASE_HOSTS_JSON
)
  throw Error('Use the disposable provider runner.');
const hosts = JSON.parse(process.env.TEST_DATABASE_HOSTS_JSON) as Record<
  DatabaseEngine,
  DatabaseHostConnection & { testContainer: string }
>;
const execute = promisify(execFile);
class DockerClientTools extends DatabaseNativeTools {
  private readonly clientImage = process.env.TYRAVEX_DATABASE_CLIENT_IMAGE;
  constructor(private readonly host: typeof hosts.postgresql) {
    super();
  }
  protected async start(
    name: Parameters<DatabaseNativeTools['executable']>[0],
    args: string[],
    env: NodeJS.ProcessEnv,
    directory: string,
  ) {
    const container = this.host.testContainer;
    if (
      !/^tyravex-(?:provider|database-test|database-audit)-[a-z0-9-]+$/.test(
        container,
      ) ||
      this.host.hostname !== '127.0.0.1' ||
      this.host.port < 1024
    )
      throw Error('Unapproved provider test target');
    const inspected = await execute('docker', [
      'inspect',
      '--format',
      '{{json .Config.Labels}}',
      container,
    ]);
    const labels = JSON.parse(inspected.stdout) as Record<string, string>;
    if (!labels['tyravex.provider-test'] && !labels['tyravex.database-test'])
      throw Error('Missing test ownership label');
    const remote = '/tmp/' + basename(directory);
    if (!this.clientImage)
      await execute('docker', [
        'exec',
        container,
        'mkdir',
        '-m',
        '700',
        remote,
      ]);
    if (
      name === 'mysql' ||
      name === 'mysqldump' ||
      name.startsWith('mariadb')
    ) {
      const file = join(directory, 'mysql.cnf');
      await writeFile(
        file,
        (await readFile(file, 'utf8')).replace(/^port=\d+$/m, 'port=3306'),
      );
    }
    if (!this.clientImage)
      await execute('docker', [
        'cp',
        directory + '/.',
        `${container}:${remote}`,
      ]);
    const clientArgs = args.map((value) =>
      value.replace(directory, remote).replace(/\\/g, '/'),
    );
    const portAt = clientArgs.indexOf('--port');
    if (portAt >= 0) clientArgs[portAt + 1] = '27017';
    if (this.clientImage) {
      // Exercise the shipped client binaries against owned disposable servers.
      // No Docker socket or existing service volume enters this container.
      const executable =
        name === 'mysql' || name === 'mysqldump'
          ? `/opt/tyravex-mysql/bin/${name}`
          : name === 'pg_dump' || name === 'pg_restore'
            ? `/usr/lib/postgresql/${env.TYRAVEX_DATABASE_PG_MAJOR}/bin/${name}`
            : name;
      const child = spawn(
        'docker',
        [
          'run',
          '--rm',
          '-i',
          '--network',
          `container:${container}`,
          '--label',
          'tyravex.database-client-test=true',
          '--mount',
          `type=bind,source=${directory},target=/input,readonly`,
          ...[
            'PGHOST',
            'PGPORT',
            'PGDATABASE',
            'PGUSER',
            'PGPASSWORD',
            'PGSSLMODE',
          ].flatMap((key) => ['--env', key]),
          this.clientImage,
          'sh',
          '-c',
          'set -eu; umask 077; mkdir -m 700 "$1"; cp -R /input/. "$1/"; chmod -R go-rwx "$1"; shift; exec "$@"',
          'database-client-test',
          remote,
          executable,
          ...clientArgs,
        ],
        {
          env: { ...env, PGHOST: '127.0.0.1', PGPORT: '5432' },
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      return child;
    }
    return spawn(
      'docker',
      [
        'exec',
        '-i',
        '-e',
        'PGHOST',
        '-e',
        'PGPORT',
        '-e',
        'PGDATABASE',
        '-e',
        'PGUSER',
        '-e',
        'PGPASSWORD',
        '-e',
        'PGSSLMODE',
        container,
        name,
        ...clientArgs,
      ],
      {
        env: { ...env, PGHOST: '127.0.0.1', PGPORT: '5432' },
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );
  }
  protected async cleanup(directory: string) {
    if (this.clientImage) return super.cleanup(directory);
    const remote = '/tmp/' + basename(directory);
    await execute('docker', [
      'exec',
      this.host.testContainer,
      'rm',
      '-f',
      `${remote}/mysql.cnf`,
      `${remote}/mongo.yml`,
      `${remote}/server.pem`,
    ]);
    await execute('docker', ['exec', this.host.testContainer, 'rmdir', remote]);
    await super.cleanup(directory);
  }
}
async function seed(target: DatabaseTenant, extra = false) {
  if (target.engine === 'postgresql') {
    const client = new Client({
      host: target.hostname,
      port: target.port,
      user: target.username,
      password: target.password,
      database: target.database,
    });
    try {
      await client.connect();
      if (!extra)
        await client.query(
          'CREATE TABLE probe (id int PRIMARY KEY, name text)',
        );
      await client.query('INSERT INTO probe VALUES ($1,$2)', [
        extra ? 2 : 1,
        extra ? 'after-backup' : 'retained-row',
      ]);
    } finally {
      await client.end();
    }
  } else if (target.engine === 'mongodb') {
    const client = new MongoClient(
      `mongodb://${target.hostname}:${target.port}`,
      {
        runtimeAdapters: { os },
        auth: { username: target.username, password: target.password },
        authSource: target.database,
      },
    );
    try {
      await client.connect();
      await client
        .db(target.database)
        .collection('probe')
        .insertOne({
          id: extra ? 2 : 1,
          name: extra ? 'after-backup' : 'retained-row',
        });
    } finally {
      await client.close();
    }
  } else {
    const client = await createConnection({
      host: target.hostname,
      port: target.port,
      user: target.username,
      password: target.password,
      database: target.database,
      serverPublicKey: target.serverPublicKey,
    });
    try {
      if (!extra)
        await client.query(
          'CREATE TABLE probe (id int PRIMARY KEY, name varchar(100))',
        );
      await client.query('INSERT INTO probe VALUES (?,?)', [
        extra ? 2 : 1,
        extra ? 'after-backup' : 'retained-row',
      ]);
    } finally {
      await client.end();
    }
  }
}
describe.each(['postgresql', 'mysql', 'mariadb', 'mongodb'] as const)(
  'Real %s browsing, native export, encryption and restore',
  (engine) => {
    jest.setTimeout(120000);
    it('uses tenant accounts for data access and round-trips the native archive', async () => {
      const host = hosts[engine];
      const registry = new DatabaseProvidersService().for(engine);
      const name = 'txd_' + randomBytes(12).toString('hex'),
        other = 'txd_' + randomBytes(12).toString('hex'),
        otherUser = 'txu_' + randomBytes(12).toString('hex'),
        user = 'txu_' + randomBytes(12).toString('hex'),
        reader = 'txu_' + randomBytes(12).toString('hex');
      const password = randomUUID();
      const directory = await mkdtemp(
        join(tmpdir(), 'tyravex-database-provider-test-'),
      );
      const previousRoot = process.env.SERVICE_DATABASE_BACKUP_DIRECTORY,
        previousKey = process.env.SERVICE_ENVIRONMENT_KEY;
      process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = directory;
      process.env.SERVICE_ENVIRONMENT_KEY = 'ea'.repeat(32);
      try {
        await registry.createDatabase(host, name);
        await registry.createUser(host, name, user, password, 'admin');
        await registry.createUser(host, name, reader, password, 'read');
        const target: DatabaseTenant = {
          ...host,
          database: name,
          username: user,
          password,
          authDatabase: name,
        };
        await seed(target);
        const browser = new DatabaseBrowser();
        const objects = await browser.objects(target);
        expect(objects.some((row) => row.name === 'probe')).toBe(true);
        const schema = engine === 'postgresql' ? 'public' : name;
        const rows = await browser.rows(
          { ...target, username: reader },
          schema,
          'probe',
        );
        expect(rows.rows).toHaveLength(1);
        expect(rows.rows[0].name).toBe('retained-row');
        await expect(
          browser.rows(target, 'unrelated', 'probe'),
        ).rejects.toThrow('DATABASE_OBJECT_INVALID');
        const tools = new DockerClientTools(host),
          store = new DatabaseArchiveStore();
        const file = await store.temporary();
        await tools.run(target, false, file);
        const archived = await store.save(name, file);
        const verified = await store.verified(name, archived);
        await seed(target, true);
        expect((await browser.rows(target, schema, 'probe')).rows).toHaveLength(
          2,
        );
        await tools.run(target, true, verified);
        const restored = await browser.rows(target, schema, 'probe');
        expect(restored.rows).toHaveLength(1);
        expect(restored.rows[0].name).toBe('retained-row');
        await registry.createDatabase(host, other);
        await registry.createUser(host, other, otherUser, password, 'admin');
        const destination = {
          ...target,
          database: other,
          username: otherUser,
          authDatabase: other,
          sourceDatabase: name,
        };
        await tools.run(destination, true, verified);
        expect(
          (
            await browser.rows(
              destination,
              engine === 'postgresql' ? 'public' : other,
              'probe',
            )
          ).rows[0].name,
        ).toBe('retained-row');
        expect((await browser.rows(target, schema, 'probe')).rows).toHaveLength(
          1,
        );
        await store.removeTemporary(file);
        await store.removeTemporary(verified);
        await store.remove(archived.id);
      } finally {
        await registry
          .dropDatabase(host, name, [user, reader])
          .catch(() => undefined);
        await registry
          .dropDatabase(host, other, [otherUser])
          .catch(() => undefined);
        await rm(directory, { recursive: true, force: true });
        if (previousRoot === undefined)
          delete process.env.SERVICE_DATABASE_BACKUP_DIRECTORY;
        else process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = previousRoot;
        if (previousKey === undefined)
          delete process.env.SERVICE_ENVIRONMENT_KEY;
        else process.env.SERVICE_ENVIRONMENT_KEY = previousKey;
      }
    });
  },
);
