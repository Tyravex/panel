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

/** Never connects to application Redis; persistence is disabled and cleanup verifies ownership. */
async function withTemporaryRedis(run) {
  const id = randomUUID();
  const name = `tyravex-redis-test-${id}`;
  try {
    docker([
      'run',
      '--detach',
      '--name',
      name,
      '--label',
      `tyravex.redis-test=${id}`,
      '--publish',
      '127.0.0.1::6379',
      '--tmpfs',
      '/data',
      'redis:7-alpine',
      'redis-server',
      '--save',
      '',
      '--appendonly',
      'no',
    ]);
    const item = JSON.parse(docker(['inspect', name]))[0];
    const port = item.NetworkSettings.Ports['6379/tcp'][0].HostPort;
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (docker(['exec', name, 'redis-cli', 'ping'], true) === 'PONG') {
        ready = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!ready) throw new Error('Temporary Redis did not become ready.');
    await run(`redis://127.0.0.1:${port}/15`);
  } finally {
    const raw = docker(['inspect', name], true);
    if (raw) {
      const item = JSON.parse(raw)[0];
      if (
        item.Name !== `/${name}` ||
        item.Config.Labels?.['tyravex.redis-test'] !== id
      )
        throw new Error('Refusing to remove an unowned Redis container.');
      docker(['rm', '--force', '--volumes', name]);
      console.log('Removed the owned Redis test container and temporary data.');
    }
  }
}

module.exports = { withTemporaryRedis };
