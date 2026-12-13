const path = require('node:path');
async function checkConnections() {
  // This module and its backend drivers resolve inside the copied/built runtime (or image), never the live checkout.
  const { testConnection } = require(path.resolve(__dirname, '../../scripts/installation/configurator/connections.cjs'));
  const postgres = new URL(process.env.DATABASE_URL), redis = new URL(process.env.REDIS_URL);
  const common = url => ({ host: url.hostname.replace(/^\[|\]$/g, ''), port: Number(url.port), username: decodeURIComponent(url.username), password: decodeURIComponent(url.password) });
  const config = { target: 'native', infrastructure: 'external',
    postgres: { ...common(postgres), port: Number(postgres.port || 5432), database: decodeURIComponent(postgres.pathname.slice(1)), tls: postgres.searchParams.get('sslmode') === 'verify-full' },
    redis: { ...common(redis), port: Number(redis.port || 6379), database: Number(redis.pathname.slice(1) || 0), tls: redis.protocol === 'rediss:' } };
  const results = await Promise.all(['postgres', 'redis'].map(kind => testConnection(config, kind)));
  if (results.some(result => !result.ok)) throw new Error('RUNTIME_CONNECTION_CHECK_FAILED');
}
if (require.main === module) {
  const deadline = setTimeout(() => { console.error('RUNTIME_CONNECTION_CHECK_FAILED'); process.exit(1); }, 12000); deadline.unref();
  checkConnections().then(() => console.log('RUNTIME_CONNECTIONS_READY_AND_DATABASE_EMPTY')).catch(() => { console.error('RUNTIME_CONNECTION_CHECK_FAILED'); process.exitCode = 1; }).finally(() => clearTimeout(deadline));
}
module.exports = { checkConnections };
