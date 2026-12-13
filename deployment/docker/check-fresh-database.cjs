const path = require('node:path');
const { Client } = require(require.resolve('pg', { paths: [path.resolve(__dirname, '../../apps/backend')] }));

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000,
    statement_timeout: 5000 });
  try {
    await client.connect();
    const result = await client.query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') AND schemaname NOT LIKE 'pg_%'");
    if (result.rows[0].count !== 0) throw new Error('not empty');
    console.log('PASS: selected installation database is empty.');
  } finally { await client.end(); }
}
main().catch(() => {
  console.error('First installation requires an empty, reachable PostgreSQL database. Existing installations must use the update procedure. No migration was started.');
  process.exitCode = 1;
});
