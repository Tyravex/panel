// Exercise the actual migration on a temporary table; persistent application data is never changed.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');
const backend = resolve(__dirname, '../../../../..');
require('dotenv').config({ path: resolve(backend, '../../.env'), quiet: true });
require('dotenv').config({ path: resolve(backend, '.env'), quiet: true });
const url = new URL(process.env.DATABASE_URL);
assert.ok(
  ['localhost', '127.0.0.1', '::1'].includes(url.hostname),
  'Only a local database may be used',
);
const sql = readFileSync(
  resolve(
    backend,
    'prisma/migrations/20261121010000_artwork_source_targets/migration.sql',
  ),
  'utf8',
);
const client = new Client({ connectionString: process.env.DATABASE_URL });
(async () => {
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TEMP TABLE "ArtworkChoice" (
      "targetKind" text NOT NULL,
      CONSTRAINT "ArtworkChoice_target_check" CHECK ("targetKind" IN ('CATEGORY','EGG','PROFILE','SERVICE'))
    ) ON COMMIT DROP`);
    await client.query(`INSERT INTO "ArtworkChoice" VALUES ('CATEGORY')`);
    await client.query(sql);
    for (const kind of [
      'CATEGORY',
      'EGG',
      'PROFILE',
      'SERVICE',
      'EGG_SOURCE',
      'PROFILE_SOURCE',
    ])
      await client.query('INSERT INTO "ArtworkChoice" VALUES ($1)', [kind]);
    assert.equal(
      (await client.query('SELECT COUNT(*)::int AS count FROM "ArtworkChoice"'))
        .rows[0].count,
      7,
    );
    await client.query('SAVEPOINT invalid_target');
    await assert.rejects(
      client.query(`INSERT INTO "ArtworkChoice" VALUES ('UNKNOWN')`),
      { code: '23514', constraint: 'ArtworkChoice_target_check' },
    );
    await client.query('ROLLBACK TO SAVEPOINT invalid_target');
    console.log(
      'PASS: migration preserves rows, accepts all six target kinds, and rejects unknown kinds.',
    );
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
})().catch((error) => {
  console.error(error.code ?? error.name);
  process.exitCode = 1;
});
