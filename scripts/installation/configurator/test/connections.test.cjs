const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const path = require('node:path');
const { createConnectionTester } = require('../connections.cjs');

const external = () => ({ target: 'docker', infrastructure: 'external',
  postgres: { host: '127.0.0.1', port: 5432, database: 'panel', username: 'owner', password: 'unit-test-only', tls: false },
  redis: { host: 'localhost', port: 6379, database: 2, username: '', password: '', tls: false } });
function drivers(behavior = {}) {
  const state = {};
  class Client extends EventEmitter {
    constructor(options) {
      super(); this.options = options; this.queries = []; this.ended = 0; this.destroyed = 0;
      this.connection = { stream: { destroy: () => { this.destroyed++; } } };
      state.pg = this;
    }
    connect() { return behavior.pgConnect ? behavior.pgConnect() : Promise.resolve(); }
    query(sql) {
      this.queries.push(sql);
      if (behavior.pgQuery) { const result = behavior.pgQuery(sql); if (result !== undefined) return result; }
      if (sql === 'SELECT 1 AS ready') return Promise.resolve({ rows: [{ ready: 1 }] });
      if (sql.includes('AS can_connect')) return Promise.resolve({ rows: [{ database: 'panel', can_connect: true, can_create_database: true, can_use_public: true, can_create_public: true, ...behavior.permissions }] });
      if (sql.includes('AS nonempty')) return Promise.resolve({ rows: [{ nonempty: behavior.nonempty === true }] });
      return Promise.resolve({ rows: [] });
    }
    end() { this.ended++; return behavior.pgEnd ? behavior.pgEnd() : Promise.resolve(); }
  }
  class Redis extends EventEmitter {
    constructor(options) { super(); this.options = options; this.disconnected = 0; this.pings = 0; state.redis = this; }
    connect() { return behavior.redisConnect ? behavior.redisConnect() : Promise.resolve(); }
    ping() { this.pings++; return behavior.redisPing ? behavior.redisPing() : Promise.resolve('PONG'); }
    disconnect() { this.disconnected++; }
  }
  return { state, Client, Redis };
}

test('PostgreSQL host test uses a read-only transaction and system catalogs, then always disconnects', async () => {
  const fake = drivers();
  const result = await createConnectionTester(fake)(external(), 'postgres');
  assert.deepEqual(result, { ok: true, code: 'HOST_POSTGRES_OK' });
  const client = fake.state.pg;
  assert.equal(client.options.host, '127.0.0.1');
  assert.equal(client.options.ssl, false);
  assert.equal(client.queries[0], 'BEGIN READ ONLY');
  assert.equal(client.queries[1], 'SELECT 1 AS ready');
  assert.equal(client.queries.at(-1), 'ROLLBACK');
  assert.ok(client.queries.some((sql) => sql.includes("nspname <> 'public'") && sql.includes('pg_catalog.pg_class') && sql.includes('pg_catalog.pg_type') && sql.includes('pg_catalog.pg_proc')));
  assert.equal(client.queries.some((sql) => /\b(?:CREATE|ALTER|DROP|TRUNCATE|INSERT|UPDATE|DELETE|GRANT|REVOKE)\s/i.test(sql)), false);
  assert.equal(client.ended, 1);
});

test('a nonempty database is refused without modifying its contents', async () => {
  const fake = drivers({ nonempty: true });
  assert.deepEqual(await createConnectionTester(fake)(external(), 'postgres'), { ok: false, code: 'HOST_POSTGRES_DATABASE_NOT_EMPTY' });
  assert.equal(fake.state.pg.ended, 1);
});

test('PostgreSQL requires database CREATE and public schema USAGE/CREATE privileges', async () => {
  for (const permission of ['can_connect', 'can_create_database', 'can_use_public', 'can_create_public']) {
    const fake = drivers({ permissions: { [permission]: false } });
    assert.deepEqual(await createConnectionTester(fake)(external(), 'postgres'), { ok: false, code: 'HOST_POSTGRES_PERMISSIONS_REQUIRED' });
    assert.equal(fake.state.pg.queries.some((sql) => sql.includes('AS nonempty')), false);
    assert.equal(fake.state.pg.ended, 1);
  }
});

test('PostgreSQL TLS verifies the actual host, including IP addresses, and preserves encoded credentials', async () => {
  const config = external();
  config.postgres.host = 'database.example.test';
  config.postgres.password = "fixture@/?&=$!()'*+%#\n";
  config.postgres.tls = true;
  const fake = drivers();
  await createConnectionTester(fake)(config, 'postgres');
  assert.equal(fake.state.pg.options.password, config.postgres.password);
  const secure = fake.state.pg.options.ssl;
  assert.equal(secure.rejectUnauthorized, true);
  assert.equal(secure.servername, config.postgres.host);
  assert.equal(secure.checkServerIdentity('ignored', { subjectaltname: 'DNS:database.example.test' }), undefined);
  assert.equal(secure.checkServerIdentity('ignored', { subjectaltname: 'DNS:attacker.example.test' }).code, 'ERR_TLS_CERT_ALTNAME_INVALID');
  config.postgres.host = '192.0.2.10';
  const ip = drivers();
  await createConnectionTester(ip)(config, 'postgres');
  assert.equal(ip.state.pg.options.ssl.servername, undefined);
  assert.equal(ip.state.pg.options.ssl.checkServerIdentity('localhost', { subjectaltname: 'DNS:localhost' }).code, 'ERR_TLS_CERT_ALTNAME_INVALID');
});

test('empty PostgreSQL passwords cannot inherit ambient PGPASSWORD or PGSSLMODE', async (t) => {
  const previous = { PGPASSWORD: process.env.PGPASSWORD, PGSSLMODE: process.env.PGSSLMODE };
  process.env.PGPASSWORD = 'ambient-password-that-must-not-be-used';
  process.env.PGSSLMODE = 'no-verify';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const config = external();
  config.postgres.password = '';
  const fake = drivers();
  assert.deepEqual(await createConnectionTester(fake)(config, 'postgres'), { ok: true, code: 'HOST_POSTGRES_OK' });
  assert.equal(typeof fake.state.pg.options.password, 'function');
  assert.equal(await fake.state.pg.options.password(), '');
  assert.equal(fake.state.pg.options.ssl, false);
  // Inspect the real driver's constructor when present; never connect it to a database.
  let Client;
  try { Client = createRequire(path.resolve(__dirname, '../../../../apps/backend/package.json'))('pg').Client; }
  catch { return; }
  const client = new Client(fake.state.pg.options);
  assert.equal(typeof client.password, 'function');
  assert.equal(await client.password(), '');
  assert.equal(client.ssl, false);
  await client.end();
});

test('driver authentication and TLS errors return bounded codes without messages, credentials, or stack traces', async () => {
  for (const [code, expected] of [['28P01', 'HOST_POSTGRES_AUTH_FAILED'], ['3D000', 'HOST_POSTGRES_DATABASE_MISSING'], ['ERR_TLS_CERT_ALTNAME_INVALID', 'HOST_POSTGRES_TLS_FAILED'], ['anything-secret', 'HOST_POSTGRES_CONNECTION_FAILED']]) {
    const fake = drivers({ pgConnect: () => Promise.reject(Object.assign(new Error('private-user private-password raw SQL details'), { code })) });
    const result = await createConnectionTester(fake)(external(), 'postgres');
    assert.deepEqual(result, { ok: false, code: expected });
    assert.equal(JSON.stringify(result).includes('private'), false);
    assert.equal(fake.state.pg.ended, 1);
  }
});

test('PostgreSQL deadlines close stalled sockets and do not leave cleanup blocking the caller', async () => {
  const never = () => new Promise(() => {});
  const fake = drivers({ pgConnect: never, pgEnd: never });
  const before = Date.now();
  assert.deepEqual(await createConnectionTester({ ...fake, timeoutMs: 20, cleanupTimeoutMs: 10 })(external(), 'postgres'), { ok: false, code: 'HOST_POSTGRES_TIMEOUT' });
  assert.ok(Date.now() - before < 1000);
  assert.ok(fake.state.pg.destroyed >= 1);
  assert.equal(fake.state.pg.ended, 1);
  assert.deepEqual(fake.state.pg.queries, []);
});

test('Redis tests only AUTH/SELECT via connection options and PING, disables retries, then disconnects', async () => {
  const fake = drivers();
  const config = external();
  config.redis.username = 'application';
  config.redis.password = 'unit-test-secret';
  assert.deepEqual(await createConnectionTester(fake)(config, 'redis'), { ok: true, code: 'HOST_REDIS_OK' });
  const client = fake.state.redis;
  assert.equal(client.options.host, 'localhost');
  assert.equal(client.options.username, 'application');
  assert.equal(client.options.password, 'unit-test-secret');
  assert.equal(client.options.db, 2);
  assert.equal(client.options.lazyConnect, true);
  assert.equal(client.options.enableOfflineQueue, false);
  assert.equal(client.options.retryStrategy, null);
  assert.equal(client.pings, 1);
  assert.ok(client.disconnected >= 1);
});

test('Redis TLS has verified hostname identity and never permits a certificate bypass', async () => {
  const config = external();
  config.redis.host = 'cache.example.test';
  config.redis.tls = true;
  const fake = drivers();
  await createConnectionTester(fake)(config, 'redis');
  assert.equal(fake.state.redis.options.tls.rejectUnauthorized, true);
  assert.equal(fake.state.redis.options.tls.servername, config.redis.host);
  assert.equal(fake.state.redis.options.tls.checkServerIdentity('ignored', { subjectaltname: 'DNS:attacker.example.test' }).code, 'ERR_TLS_CERT_ALTNAME_INVALID');
});

test('Redis ACL usernames retain an explicitly empty password rather than an undefined auth argument', async () => {
  const config = external();
  config.redis.username = 'nopass-user';
  const fake = drivers();
  await createConnectionTester(fake)(config, 'redis');
  assert.equal(fake.state.redis.options.username, 'nopass-user');
  assert.equal(fake.state.redis.options.password, '');
});

test('Redis authentication failures and deadlines are safe and always disconnect', async () => {
  const denied = drivers({ redisConnect: () => Promise.reject(new Error('WRONGPASS private-secret')) });
  assert.deepEqual(await createConnectionTester(denied)(external(), 'redis'), { ok: false, code: 'HOST_REDIS_AUTH_FAILED' });
  assert.ok(denied.state.redis.disconnected >= 1);
  const stalled = drivers({ redisPing: () => new Promise(() => {}) });
  assert.deepEqual(await createConnectionTester({ ...stalled, timeoutMs: 20 })(external(), 'redis'), { ok: false, code: 'HOST_REDIS_TIMEOUT' });
  assert.ok(stalled.state.redis.disconnected >= 1);
});

test('Redis preserves an emitted auth or TLS failure when connect later rejects with a generic close error', async () => {
  for (const [firstError, expected] of [
    [new Error('WRONGPASS private-user private-password'), 'HOST_REDIS_AUTH_FAILED'],
    [Object.assign(new Error('private certificate connection details'), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' }), 'HOST_REDIS_TLS_FAILED'],
  ]) {
    const fake = drivers({ redisConnect: () => {
      fake.state.redis.emit('error', firstError);
      fake.state.redis.emit('error', new Error('Connection is closed.'));
      return Promise.reject(new Error('Connection is closed.'));
    } });
    const result = await createConnectionTester(fake)(external(), 'redis');
    assert.deepEqual(result, { ok: false, code: expected });
    assert.equal(JSON.stringify(result).includes('private'), false);
    assert.equal(fake.state.redis.pings, 0);
    assert.ok(fake.state.redis.disconnected >= 1);
  }
});

test('Redis retains the first classified event and does not report success after an emitted auth failure', async () => {
  const fake = drivers({ redisConnect: () => {
    fake.state.redis.emit('error', new Error('WRONGPASS private-credentials'));
    fake.state.redis.emit('error', Object.assign(new Error('private TLS details'), { code: 'CERT_HAS_EXPIRED' }));
    return Promise.resolve();
  } });
  assert.deepEqual(await createConnectionTester(fake)(external(), 'redis'), { ok: false, code: 'HOST_REDIS_AUTH_FAILED' });
  assert.equal(fake.state.redis.pings, 0);
  assert.ok(fake.state.redis.disconnected >= 1);
});

test('managed infrastructure and invalid configurations do not create any connections', async () => {
  const fake = drivers();
  const inspect = createConnectionTester(fake);
  assert.deepEqual(await inspect({ target: 'docker', infrastructure: 'managed' }, 'postgres'), { ok: true, code: 'MANAGED_INFRASTRUCTURE' });
  assert.deepEqual(await inspect(external(), 'shell'), { ok: false, code: 'HOST_CONNECTION_KIND_INVALID' });
  assert.deepEqual(await inspect({ target: 'native', infrastructure: 'managed' }, 'redis'), { ok: false, code: 'HOST_CONFIGURATION_INVALID' });
  assert.deepEqual(fake.state, {});
});

test('the configurator imports without pg/ioredis installed and reports dependencies only when requested', () => {
  const script = `const assert=require('node:assert/strict');const Module=require('node:module');const original=Module._load;let loads=0;Module._load=function(name,...args){if(name==='pg'||name==='ioredis'){loads++;throw new Error('module dependency unavailable private details');}return original.call(this,name,...args)};const {testConnection}=require(${JSON.stringify(require.resolve('../connections.cjs'))});assert.equal(loads,0);const config=${JSON.stringify(external())};(async()=>{const postgres=await testConnection(config,'postgres');const redis=await testConnection(config,'redis');assert.equal(loads,2);process.stdout.write(JSON.stringify({postgres,redis}));})().catch(()=>{process.exitCode=1;});`;
  const result = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', shell: false });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { postgres: { ok: false, code: 'DEPENDENCIES_MISSING' }, redis: { ok: false, code: 'DEPENDENCIES_MISSING' } });
});
