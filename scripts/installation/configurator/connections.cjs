const path = require('node:path');
const { createRequire } = require('node:module');
const { isIP } = require('node:net');
const tls = require('node:tls');
const { connectionEnvironment } = require('./configuration.cjs');

const backendRequire = createRequire(path.resolve(__dirname, '../../../apps/backend/package.json'));
const PERMISSIONS_SQL = `SELECT current_database() AS database,
  has_database_privilege(current_user,current_database(),'CONNECT') AS can_connect,
  has_database_privilege(current_user,current_database(),'CREATE') AS can_create_database,
  has_schema_privilege(current_user,'public','USAGE') AS can_use_public,
  has_schema_privilege(current_user,'public','CREATE') AS can_create_public`;
const CATALOGS = [['pg_class', 'relnamespace'], ['pg_proc', 'pronamespace'], ['pg_type', 'typnamespace'],
  ['pg_operator', 'oprnamespace'], ['pg_opclass', 'opcnamespace'], ['pg_opfamily', 'opfnamespace'],
  ['pg_collation', 'collnamespace'], ['pg_conversion', 'connamespace'], ['pg_ts_config', 'cfgnamespace'],
  ['pg_ts_dict', 'dictnamespace'], ['pg_ts_parser', 'prsnamespace'], ['pg_ts_template', 'tmplnamespace']];
// Every identifier below is a fixed system catalog name, never form input. No application rows are read.
const EMPTY_SQL = `WITH user_namespace AS (
  SELECT oid,nspname FROM pg_catalog.pg_namespace
  WHERE nspname NOT IN ('pg_catalog','information_schema','pg_toast')
    AND nspname !~ '^pg_(toast_)?temp_[0-9]+$'
) SELECT EXISTS(SELECT 1 FROM user_namespace WHERE nspname <> 'public')
  OR ${CATALOGS.map(([catalog, column]) => `EXISTS(SELECT 1 FROM pg_catalog.${catalog} WHERE ${column} IN (SELECT oid FROM user_namespace))`).join('\n  OR ')}
  OR EXISTS(SELECT 1 FROM pg_catalog.pg_extension WHERE extname <> 'plpgsql')
  OR EXISTS(SELECT 1 FROM pg_catalog.pg_foreign_server)
  OR EXISTS(SELECT 1 FROM pg_catalog.pg_foreign_data_wrapper)
  OR EXISTS(SELECT 1 FROM pg_catalog.pg_largeobject_metadata) AS nonempty`;

function connectionOptions(environment, kind) {
  const url = new URL(kind === 'postgres' ? environment.DATABASE_URL : environment.REDIS_URL);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const encrypted = kind === 'postgres' ? url.searchParams.get('sslmode') === 'verify-full' : url.protocol === 'rediss:';
  const secure = encrypted ? {
    rejectUnauthorized: true,
    ...(isIP(hostname) ? {} : { servername: hostname }),
    checkServerIdentity: (_server, certificate) => tls.checkServerIdentity(hostname, certificate),
  } : undefined;
  return { host: hostname, port: Number(url.port), database: decodeURIComponent(url.pathname.slice(1)),
    username: decodeURIComponent(url.username), password: decodeURIComponent(url.password), secure };
}
function deadline(operation, milliseconds, abort = () => {}) {
  let timer;
  return Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { abort(); } catch { /* Cleanup must never expose connection details. */ }
      const error = new Error('HOST_TEST_TIMEOUT');
      error.code = 'HOST_TEST_TIMEOUT';
      reject(error);
    }, milliseconds);
  })]).finally(() => clearTimeout(timer));
}
function safeCode(kind, error) {
  const code = error && typeof error.code === 'string' ? error.code : '';
  const message = error && typeof error.message === 'string' ? error.message : '';
  if (code === 'HOST_TEST_TIMEOUT' || ['ETIMEDOUT', 'QUERY_TIMEOUT'].includes(code)) return `HOST_${kind}_TIMEOUT`;
  if (['Query read timeout', 'timeout expired', 'Command timed out'].includes(message)) return `HOST_${kind}_TIMEOUT`;
  if (kind === 'REDIS' && /^(?:WRONGPASS|NOAUTH)\b/.test(message)) return 'HOST_REDIS_AUTH_FAILED';
  if (kind === 'REDIS' && /^NOPERM\b/.test(message)) return 'HOST_REDIS_PERMISSIONS_REQUIRED';
  if (['28P01', '28000'].includes(code)) return `HOST_${kind}_AUTH_FAILED`;
  if (code === '3D000') return 'HOST_POSTGRES_DATABASE_MISSING';
  if (code === '42501') return 'HOST_POSTGRES_PERMISSIONS_REQUIRED';
  if (['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID'].includes(code)) return `HOST_${kind}_TLS_FAILED`;
  return `HOST_${kind}_CONNECTION_FAILED`;
}

/** Injectable constructors let unit tests exercise cleanup and deadlines without contacting any database. */
function createConnectionTester({ Client, Redis, timeoutMs = 8000, cleanupTimeoutMs = 250 } = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 || !Number.isInteger(cleanupTimeoutMs) || cleanupTimeoutMs < 1 || cleanupTimeoutMs > 1000) throw new Error('Invalid host-test deadline');
  return async function testConnection(config, kind) {
    if (!['postgres', 'redis'].includes(kind)) return { ok: false, code: 'HOST_CONNECTION_KIND_INVALID' };
    if (!config || !['docker', 'native'].includes(config.target)) return { ok: false, code: 'HOST_CONFIGURATION_INVALID' };
    if (config.infrastructure === 'managed' && config.target === 'docker') return { ok: true, code: 'MANAGED_INFRASTRUCTURE' };
    let options;
    try { options = connectionOptions(connectionEnvironment(config), kind); }
    catch { return { ok: false, code: 'HOST_CONFIGURATION_INVALID' }; }
    if (kind === 'postgres') {
      let Driver;
      try { Driver = Client || backendRequire('pg').Client; }
      catch { return { ok: false, code: 'DEPENDENCIES_MISSING' }; }
      let client;
      let active = true;
      let transaction = false;
      const destroy = () => { try { client?.connection?.stream?.destroy(); } catch { /* Driver cleanup cannot escape its bounded result. */ } };
      try {
        client = new Driver({ host: options.host, port: options.port, user: options.username, password: options.password || (() => ''),
          database: options.database, ssl: options.secure || false, application_name: 'Tyravex-Configurator/host-test',
          options: ' ', client_encoding: 'UTF8',
          connectionTimeoutMillis: Math.min(timeoutMs, 4000), query_timeout: Math.min(timeoutMs, 3000), statement_timeout: Math.min(timeoutMs, 3000),
        });
        client.on?.('error', () => {});
        return await deadline(async () => {
          await client.connect();
          if (!active) return { ok: false, code: 'HOST_POSTGRES_TIMEOUT' };
          await client.query('BEGIN READ ONLY');
          transaction = true;
          if (!active) return { ok: false, code: 'HOST_POSTGRES_TIMEOUT' };
          const ready = await client.query('SELECT 1 AS ready');
          if (!active) return { ok: false, code: 'HOST_POSTGRES_TIMEOUT' };
          if (ready.rows?.[0]?.ready !== 1) return { ok: false, code: 'HOST_POSTGRES_CONNECTION_FAILED' };
          const permissions = (await client.query(PERMISSIONS_SQL)).rows?.[0];
          if (!active) return { ok: false, code: 'HOST_POSTGRES_TIMEOUT' };
          if (!permissions || permissions.database !== options.database || !['can_connect', 'can_create_database', 'can_use_public', 'can_create_public'].every((key) => permissions[key] === true)) return { ok: false, code: 'HOST_POSTGRES_PERMISSIONS_REQUIRED' };
          const empty = (await client.query(EMPTY_SQL)).rows?.[0];
          if (!active) return { ok: false, code: 'HOST_POSTGRES_TIMEOUT' };
          if (!empty || typeof empty.nonempty !== 'boolean') return { ok: false, code: 'HOST_POSTGRES_CONNECTION_FAILED' };
          return empty.nonempty ? { ok: false, code: 'HOST_POSTGRES_DATABASE_NOT_EMPTY' } : { ok: true, code: 'HOST_POSTGRES_OK' };
        }, timeoutMs, () => { active = false; destroy(); });
      } catch (error) { return { ok: false, code: safeCode('POSTGRES', error) }; }
      finally {
        active = false;
        if (client) {
          try { if (transaction) await deadline(() => client.query('ROLLBACK'), cleanupTimeoutMs, destroy); }
          catch { destroy(); }
          try { await deadline(() => client.end(), cleanupTimeoutMs, destroy); }
          catch { destroy(); }
        }
      }
    }
    let Driver;
    try { const dependency = Redis || backendRequire('ioredis'); Driver = dependency.default || dependency; }
    catch { return { ok: false, code: 'DEPENDENCIES_MISSING' }; }
    let client;
    let active = true;
    let eventFailureCode;
    try {
      client = new Driver({ host: options.host, port: options.port, db: Number(options.database),
        username: options.username || undefined, password: options.username ? options.password : (options.password || undefined),
        ...(options.secure ? { tls: options.secure } : {}), lazyConnect: true, enableOfflineQueue: false,
        enableReadyCheck: false, retryStrategy: null, maxRetriesPerRequest: 0,
        connectTimeout: Math.min(timeoutMs, 4000), commandTimeout: Math.min(timeoutMs, 3000),
      });
      client.on?.('error', (error) => {
        const code = safeCode('REDIS', error);
        // ioredis may emit the useful AUTH/TLS failure before rejecting connect with "Connection is closed".
        // Retain only the first sanitized classification, never the driver error or its command arguments.
        if (!eventFailureCode && code !== 'HOST_REDIS_CONNECTION_FAILED') eventFailureCode = code;
      });
      return await deadline(async () => {
        await client.connect();
        if (eventFailureCode) return { ok: false, code: eventFailureCode };
        if (!active) return { ok: false, code: 'HOST_REDIS_TIMEOUT' };
        const reply = await client.ping();
        if (eventFailureCode) return { ok: false, code: eventFailureCode };
        return reply === 'PONG' ? { ok: true, code: 'HOST_REDIS_OK' } : { ok: false, code: 'HOST_REDIS_CONNECTION_FAILED' };
      }, timeoutMs, () => { active = false; client.disconnect(false); });
    } catch (error) { return { ok: false, code: eventFailureCode || safeCode('REDIS', error) }; }
    finally { active = false; try { client?.disconnect(false); } catch { /* Nothing is returned from driver errors. */ } }
  };
}

const testConnection = createConnectionTester();
module.exports = { testConnection, createConnectionTester };
