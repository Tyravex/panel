const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { join, dirname, resolve } = require('node:path');
const { withTemporaryPostgres } = require('./temporary-postgres.cjs');
const backend = resolve(__dirname, '../..');
function docker(args, optional = false) {
  const result = spawnSync('docker', args, { encoding: 'utf8', shell: false });
  if (result.status !== 0) {
    if (optional) return null;
    throw new Error(`Docker test operation ${args[0]} failed.`);
  }
  return result.stdout.trim();
}
async function withHost(engine, image, targetPort, run) {
  const id = randomUUID(),
    name = `tyravex-provider-${engine}-${id}`,
    password = randomUUID();
  const prefix = engine === 'mysql' ? 'MYSQL' : 'MARIADB';
  const environment =
    engine === 'mongodb'
      ? [
          'MONGO_INITDB_ROOT_USERNAME=tyravex_test',
          `MONGO_INITDB_ROOT_PASSWORD=${password}`,
        ]
      : [`${prefix}_ROOT_PASSWORD=${password}`, `${prefix}_ROOT_HOST=%`];
  try {
    console.log(`Starting disposable ${engine} provider test host.`);
    docker([
      'run',
      '--detach',
      '--name',
      name,
      '--label',
      `tyravex.provider-test=${id}`,
      '--publish',
      `127.0.0.1::${targetPort}`,
      '--tmpfs',
      engine === 'mongodb' ? '/data/db' : '/var/lib/mysql',
      ...environment.flatMap((value) => ['--env', value]),
      image,
    ]);
    const item = JSON.parse(docker(['inspect', name]))[0],
      binding = item.NetworkSettings.Ports[`${targetPort}/tcp`][0];
    if (binding.HostIp !== '127.0.0.1')
      throw new Error('Invalid test host binding.');
    const host = {
      engine,
      hostname: '127.0.0.1',
      port: Number(binding.HostPort),
      username: engine === 'mongodb' ? 'tyravex_test' : 'root',
      password,
      tls: false,
    };
    let ready = false,
      lastCode = '';
    for (let attempt = 0; attempt < 300; attempt++) {
      try {
        if (engine === 'mongodb') {
          const { MongoClient } = require('mongodb');
          const client = new MongoClient(`mongodb://127.0.0.1:${host.port}`, {
            auth: { username: host.username, password },
            authSource: 'admin',
            serverSelectionTimeoutMS: 500,
          });
          try {
            await client.connect();
            ready = true;
          } finally {
            await client.close();
          }
        } else {
          if (engine === 'mysql')
            host.serverPublicKey =
              docker(
                ['exec', name, 'cat', '/var/lib/mysql/public_key.pem'],
                true,
              ) || undefined;
          const { createConnection } = require('mysql2/promise');
          const client = await createConnection({
            host: host.hostname,
            port: host.port,
            user: host.username,
            password,
            serverPublicKey: host.serverPublicKey,
            connectTimeout: 500,
          });
          await client.end();
          ready = true;
        }
      } catch (error) {
        lastCode = String(error.code || error.name || 'connection-failed');
      }
      if (ready) break;
      await new Promise((done) => setTimeout(done, 500));
    }
    if (!ready)
      throw new Error(
        `${engine} test host did not become ready (${lastCode}).`,
      );
    return await run({ ...host, testContainer: name });
  } finally {
    const raw = docker(['inspect', name], true);
    if (raw) {
      const item = JSON.parse(raw)[0];
      if (
        item.Name !== `/${name}` ||
        item.Config.Labels?.['tyravex.provider-test'] !== id
      )
        throw new Error('Refusing to delete an unowned provider container.');
      docker(['rm', '--force', '--volumes', name]);
      console.log(`Removed owned ${engine} test container.`);
    }
  }
}
if (require.main === module) withTemporaryPostgres(async (url, postgres) => {
  const parsed = new URL(url);
  const postgresql = {
    engine: 'postgresql',
    testContainer: postgres.containerName,
    hostname: '127.0.0.1',
    port: Number(parsed.port),
    username: parsed.username,
    password: parsed.password,
    tls: false,
  };
  await withHost('mariadb', 'mariadb:11.4', 3306, async (mariadb) =>
    withHost('mysql', 'mysql:8.4', 3306, async (mysql) =>
      withHost('mongodb', 'mongo:8', 27017, async (mongodb) => {
        const jest = join(
          dirname(require.resolve('jest/package.json')),
          'bin/jest.js',
        );
        const result = spawnSync(
          process.execPath,
          [jest, '--config', 'jest.providers.config.cjs', '--runInBand'],
          {
            cwd: backend,
            env: {
              ...process.env,
              TYRAVEX_PROVIDER_TESTS_ACTIVE: '1',
              TEST_DATABASE_HOSTS_JSON: JSON.stringify({
                postgresql,
                mariadb,
                mysql,
                mongodb,
              }),
            },
            stdio: 'inherit',
            shell: false,
          },
        );
        if (result.status !== 0)
          throw new Error('Service database provider tests failed.');
      }),
    ),
  );
}).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
