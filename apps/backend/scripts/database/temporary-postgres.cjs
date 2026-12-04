const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

function docker(args, optional = false) {
  const result = spawnSync('docker', args, { encoding: 'utf8', shell: false });
  if (result.status !== 0) {
    if (optional) return null;
    throw new Error(`Docker ${args[0]} failed: ${result.stderr}`);
  }
  return result.stdout.trim();
}

/** Creates disposable storage and deletes only a container carrying this run's unique label. */
async function withTemporaryPostgres(run) {
  const id = randomUUID();
  const name = `tyravex-database-audit-${id}`;
  const password = randomUUID();
  try {
    docker([
      'run',
      '--detach',
      '--name',
      name,
      '--label',
      `tyravex.database-test=${id}`,
      '--publish',
      '127.0.0.1::5432',
      '--tmpfs',
      '/var/lib/postgresql/data',
      '--env',
      'POSTGRES_USER=tyravex_test',
      '--env',
      `POSTGRES_PASSWORD=${password}`,
      '--env',
      'POSTGRES_DB=tyravex_integration',
      'postgres:15',
    ]);
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (
        docker(
          [
            'exec',
            name,
            'pg_isready',
            '-h',
            '127.0.0.1',
            '-U',
            'tyravex_test',
            '-d',
            'tyravex_integration',
          ],
          true,
        ) !== null
      ) {
        ready = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    if (!ready) throw new Error('Temporary PostgreSQL did not become ready.');
    const item = JSON.parse(docker(['inspect', name]))[0];
    const port = item.NetworkSettings.Ports['5432/tcp'][0].HostPort;
    if (
      item.Name !== `/${name}` ||
      item.Config.Labels?.['tyravex.database-test'] !== id ||
      item.NetworkSettings.Ports['5432/tcp'][0].HostIp !== '127.0.0.1' ||
      !/^\d{4,5}$/.test(port) ||
      Number(port) > 65535
    )
      throw new Error('Temporary PostgreSQL binding could not be verified.');
    const url = `postgresql://tyravex_test:${password}@127.0.0.1:${port}/tyravex_integration?schema=public`;
    await run(url, { containerName: name });
  } finally {
    const raw = docker(['inspect', name], true);
    if (raw) {
      const item = JSON.parse(raw)[0];
      if (
        item.Name !== `/${name}` ||
        item.Config.Labels?.['tyravex.database-test'] !== id
      )
        throw new Error('Refusing to remove an unowned test container.');
      docker(['rm', '--force', '--volumes', name]);
      console.log(
        'Removed the owned PostgreSQL test container and temporary data.',
      );
    }
  }
}

module.exports = { withTemporaryPostgres };
