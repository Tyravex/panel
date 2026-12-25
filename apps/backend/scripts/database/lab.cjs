/* Persistent local database hosts. Never target or remove the panel's own containers. */
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const directory = path.join(root, 'local-data/database-lab');
const envFile = path.join(directory, 'hosts.env');
const compose = path.join(root, 'docker-compose.database-lab.yml');
const dotenv = require(path.join(root, 'apps/backend/node_modules/dotenv'));
const hosts = [
  {
    engine: 'postgresql',
    name: 'Test PostgreSQL',
    port: 15432,
    username: 'tyravex_admin',
    key: 'LAB_POSTGRES_PASSWORD',
  },
  {
    engine: 'mysql',
    name: 'Test MySQL',
    port: 13306,
    username: 'root',
    key: 'LAB_MYSQL_PASSWORD',
  },
  {
    engine: 'mariadb',
    name: 'Test MariaDB',
    port: 13307,
    username: 'root',
    key: 'LAB_MARIADB_PASSWORD',
  },
  {
    engine: 'mongodb',
    name: 'Test MongoDB',
    port: 17017,
    username: 'tyravex_admin',
    key: 'LAB_MONGO_PASSWORD',
    authDatabase: 'admin',
  },
];
function docker(args) {
  return execFileSync('docker', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1024 * 1024,
  });
}
function ensureSecrets() {
  if (fs.existsSync(envFile)) return;
  // Lost credentials must not be silently replaced while persistent data still exists.
  if (
    docker([
      'volume',
      'ls',
      '--filter',
      'label=com.docker.compose.project=tyravex-database-lab',
      '--format',
      '{{.Name}}',
    ]).trim()
  )
    throw Error('DATABASE_LAB_CREDENTIALS_MISSING_FOR_EXISTING_VOLUMES');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') {
    // A SID avoids locale/code-page corruption in non-ASCII Windows account names.
    const identity = execFileSync('whoami', ['/user', '/fo', 'csv', '/nh'], {
      encoding: 'utf8',
      windowsHide: true,
    }).match(/S-1-\d+(?:-\d+)+/)?.[0];
    if (!identity) throw Error('DATABASE_LAB_WINDOWS_IDENTITY_REQUIRED');
    execFileSync(
      'icacls',
      [
        directory,
        '/inheritance:r',
        '/grant:r',
        `*${identity}:(OI)(CI)F`,
        '/grant:r',
        '*S-1-5-18:(OI)(CI)F',
      ],
      { windowsHide: true, stdio: 'pipe' },
    );
  }
  fs.writeFileSync(
    envFile,
    hosts
      .map((host) => `${host.key}=${randomBytes(18).toString('hex')}`)
      .join('\n') + '\n',
    { flag: 'wx', mode: 0o600 },
  );
}
function composition(...args) {
  return docker([
    'compose',
    '--project-name',
    'tyravex-database-lab',
    '--env-file',
    envFile,
    '--file',
    compose,
    ...args,
  ]);
}
async function register() {
  const env = dotenv.parse(
    fs.readFileSync(path.join(root, 'apps/backend/.env')),
  );
  const target = new URL(env.DATABASE_URL);
  if (
    !['localhost', '127.0.0.1'].includes(target.hostname) ||
    target.port !== '5433' ||
    target.pathname !== '/tyravex'
  )
    throw Error('UNAPPROVED_PANEL_DATABASE');
  Object.assign(process.env, env);
  const { PrismaService } = require(
    path.join(root, 'apps/backend/dist/src/prisma/prisma.service.js'),
  );
  const { DatabaseHostsService } = require(
    path.join(
      root,
      'apps/backend/dist/src/modules/services/databases/database-hosts.service.js',
    ),
  );
  const { DatabaseProvidersService } = require(
    path.join(
      root,
      'apps/backend/dist/src/modules/services/databases/providers/database-providers.service.js',
    ),
  );
  const db = new PrismaService();
  try {
    const owner = await db.user.findFirst({
      where: { isActive: true, roles: { some: { role: { name: 'Owner' } } } },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    if (!owner) throw Error('ACTIVE_OWNER_REQUIRED');
    const service = new DatabaseHostsService(
      db,
      new DatabaseProvidersService(),
    );
    const credentials = dotenv.parse(fs.readFileSync(envFile));
    for (const host of hosts) {
      let serverPublicKey;
      if (host.engine === 'mysql')
        serverPublicKey = composition(
          'exec',
          '-T',
          'mysql',
          'cat',
          '/var/lib/mysql/public_key.pem',
        ).trim();
      const current = (await service.list()).hosts.find(
        (item) =>
          item.hostname === '127.0.0.1' &&
          item.port === host.port &&
          item.engine === host.engine,
      );
      const dto = {
        name: host.name,
        engine: host.engine,
        hostname: '127.0.0.1',
        port: host.port,
        username: host.username,
        password: credentials[host.key],
        tls: false,
        enabled: true,
        maxDatabases: 20,
        ...(host.authDatabase ? { authDatabase: host.authDatabase } : {}),
        ...(serverPublicKey ? { serverPublicKey } : {}),
      };
      const connection = { ...dto, authDatabase: host.authDatabase };
      // Check the actual login before publishing a host in the panel.
      await new DatabaseProvidersService().for(host.engine).test(connection);
      const saved = await service.save(owner.id, dto, current?.id);
      await service.test(owner.id, saved.id);
      console.log(`${host.name}: ready, registered at 127.0.0.1:${host.port}`);
    }
  } finally {
    await db.$disconnect();
  }
}
async function main() {
  const mode = process.argv[2] || 'status';
  if (
    ![
      'up',
      'status',
      'credentials',
      'register',
      'stop',
      'verify-network',
    ].includes(mode)
  )
    throw Error(
      'Use up, status, credentials, register, verify-network or stop.',
    );
  if (mode === 'up') {
    ensureSecrets();
    composition('up', '--detach', '--wait', '--wait-timeout', '180');
    console.log('Database lab containers are healthy.');
    await register();
  } else {
    if (!fs.existsSync(envFile))
      throw Error('Run the database lab helper with up first.');
    if (mode === 'register') await register();
    if (mode === 'status') console.log(composition('ps', '--format', 'json'));
    if (mode === 'stop') {
      composition('stop');
      console.log(
        'Stopped database lab only. Persistent volumes are retained.',
      );
    }
    if (mode === 'verify-network') {
      const result = docker([
        'run',
        '--rm',
        '--label',
        'dev.tyravex.purpose=database-lab-probe',
        '--env-file',
        envFile,
        '--entrypoint',
        'sh',
        'postgres:17',
        '-c',
        'PGPASSWORD="$LAB_POSTGRES_PASSWORD" psql --host=host.docker.internal --port=15432 --username=tyravex_admin --dbname=postgres --tuples-only --command="SELECT 1"',
      ]);
      if (result.trim() !== '1')
        throw Error('DATABASE_LAB_CONTAINER_ROUTE_FAILED');
      console.log(
        'Verified container-to-host route: host.docker.internal:15432',
      );
    }
    if (mode === 'credentials') {
      const credentials = dotenv.parse(fs.readFileSync(envFile));
      console.log(
        JSON.stringify(
          hosts.map((host) => ({
            name: host.name,
            engine: host.engine,
            hostname: '127.0.0.1',
            port: host.port,
            username: host.username,
            password: credentials[host.key],
            ...(host.authDatabase ? { authDatabase: host.authDatabase } : {}),
          })),
          null,
          2,
        ),
      );
    }
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(
      /^[A-Z_]+$/.test(error.message)
        ? error.message
        : `DATABASE_LAB_OPERATION_FAILED (${String(error.code ?? error.status ?? error.name)})`,
    );
    process.exitCode = 1;
  });
