const { spawnSync } = require('node:child_process');
const { resolve, dirname, join } = require('node:path');
const { withTemporaryPostgres } = require('./database/temporary-postgres.cjs');
const { withTemporaryRedis } = require('./database/temporary-redis.cjs');
const backend = resolve(__dirname, '..');

function cli(packageName, ...parts) {
  return join(
    dirname(require.resolve(`${packageName}/package.json`)),
    ...parts,
  );
}

withTemporaryPostgres(async (url) =>
  withTemporaryRedis(async (redisUrl) => {
    // Child processes get only this disposable target; no application .env is loaded here.
    const env = {
      ...process.env,
      DATABASE_URL: url,
      TEST_DATABASE_URL: url,
      TYRAVEX_TEST_DATABASE_ACTIVE: '1',
      TYRAVEX_TEST_POSTGRES_PORT: new URL(url).port,
      REDIS_URL: redisUrl,
      REDIS_TEST_URL: redisUrl,
      TYRAVEX_TEST_REDIS_ACTIVE: '1',
    };
    const run = (args) => {
      const result = spawnSync(process.execPath, args, {
        cwd: backend,
        env,
        stdio: 'inherit',
        shell: false,
      });
      if (result.status !== 0)
        throw new Error(
          `Database validation command failed with exit code ${result.status}.`,
        );
    };
    run([cli('prisma', 'build', 'index.js'), 'migrate', 'deploy']);
    run([
      cli('jest', 'bin', 'jest.js'),
      '--config',
      'jest.database.config.cjs',
      '--runInBand',
      ...process.argv.slice(2).filter((argument) => argument !== '--'),
    ]);
  }),
).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
