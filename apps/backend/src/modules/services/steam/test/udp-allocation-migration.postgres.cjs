// Validate only a temporary table in a rolled-back transaction, never service data.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');
const backend = resolve(__dirname, '../../../../..');
require('dotenv').config({ path: resolve(backend, '../../.env'), quiet: true });
require('dotenv').config({ path: resolve(backend, '.env'), quiet: true });
assert.ok(
  ['localhost', '127.0.0.1', '::1'].includes(
    new URL(process.env.DATABASE_URL).hostname,
  ),
);
const sql = readFileSync(
  resolve(
    backend,
    'prisma/migrations/20261121020000_udp_service_allocation/migration.sql',
  ),
  'utf8',
);
const client = new Client({ connectionString: process.env.DATABASE_URL });
(async () => {
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TEMP TABLE "ServicePortAllocation" ("hostPort" int NOT NULL, "protocol" text NOT NULL,
      CONSTRAINT "ServicePortAllocation_port_check" CHECK ("hostPort" BETWEEN 1024 AND 65535 AND "protocol" = 'tcp')) ON COMMIT DROP`);
    await client.query(
      `INSERT INTO "ServicePortAllocation" VALUES (25565,'tcp')`,
    );
    await client.query(sql);
    await client.query(
      `INSERT INTO "ServicePortAllocation" VALUES (2456,'udp'),(2457,'udp')`,
    );
    assert.equal(
      (
        await client.query(
          'SELECT COUNT(*)::int AS count FROM "ServicePortAllocation"',
        )
      ).rows[0].count,
      3,
    );
    for (const [port, protocol] of [
      [80, 'udp'],
      [65536, 'udp'],
      [2456, 'invalid'],
    ]) {
      await client.query('SAVEPOINT invalid_port');
      await assert.rejects(
        client.query('INSERT INTO "ServicePortAllocation" VALUES ($1,$2)', [
          port,
          protocol,
        ]),
        { code: '23514', constraint: 'ServicePortAllocation_port_check' },
      );
      await client.query('ROLLBACK TO SAVEPOINT invalid_port');
    }
    console.log(
      'PASS: TCP data preserved, UDP pair accepted, invalid ports/protocols rejected.',
    );
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
})().catch((error) => {
  console.error(error.code ?? error.name);
  process.exitCode = 1;
});
