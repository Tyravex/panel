const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { dirname, join, resolve } = require('node:path');
const { withTemporaryPostgres } = require('../database/temporary-postgres.cjs');

const backend = resolve(__dirname, '../..');
function cli(name, ...parts) { return join(dirname(require.resolve(`${name}/package.json`)), ...parts); }

async function main() {
  // Compile before creating any containers or changing a database.
  for (const args of [[cli('typescript', 'bin', 'tsc'), '-b'], [cli('tsc-alias', 'dist', 'bin', 'index.js'), '-p', 'tsconfig.json']]) {
    const build = spawnSync(process.execPath, args, { cwd: backend, stdio: 'inherit', shell: false });
    if (build.status !== 0) throw new Error('Performance harness compilation failed.');
  }
  await withTemporaryPostgres(async databaseUrl => {
    const env = { ...process.env, NODE_ENV: 'test',
      DATABASE_URL: databaseUrl, TEST_DATABASE_URL: databaseUrl, TYRAVEX_TEST_DATABASE_ACTIVE: '1',
      TYRAVEX_TEST_POSTGRES_PORT: new URL(databaseUrl).port,
      TYRAVEX_PERFORMANCE_TEST_ACTIVE: '1', JWT_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
      REDIS_URL: '', JOB_WORKER_ENABLED: 'false', SERVICE_AGENT_COMMANDS_ENABLED: 'false' };
    const migrate = spawnSync(process.execPath, [cli('prisma', 'build', 'index.js'), 'migrate', 'deploy'], { cwd: backend, env, stdio: 'inherit', shell: false });
    if (migrate.status !== 0) throw new Error('Disposable performance database migrations failed.');
    await new Promise((resolveRun, reject) => {
      const child = spawn(process.execPath, ['dist/src/test/performance/run-performance.js'], { cwd: backend, env, stdio: 'inherit', windowsHide: true });
      const cancel = () => {
        // Windows must also terminate the owned load-generator child process.
        if (process.platform === 'win32' && child.pid)
          spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', shell: false });
        else child.kill('SIGTERM');
      };
      const timeout = setTimeout(cancel, 12 * 60 * 1000);
      process.once('SIGINT', cancel);
      process.once('SIGTERM', cancel);
      child.once('error', reject);
      child.once('close', code => {
        clearTimeout(timeout);
        process.removeListener('SIGINT', cancel);
        process.removeListener('SIGTERM', cancel);
        if (code === 0) resolveRun();
        else reject(new Error('Performance validation failed; inspect the report if generated.'));
      });
    });
  });
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
