import { Client, type ClientConfig } from 'pg';

/** Restore tools emit version-specific SQL, so match the actual destination server. */
export async function postgresServerMajor(
  config: ClientConfig,
): Promise<string> {
  const client = new Client({
    ...config,
    connectionTimeoutMillis: 10000,
    query_timeout: 10000,
  });
  try {
    await client.connect();
    const { rows } = await client.query<{ version: string }>(
      "SELECT current_setting('server_version_num') AS version",
    );
    const major = Math.floor(Number(rows[0]?.version) / 10000);
    if (!Number.isSafeInteger(major) || major < 10 || major > 99)
      throw new Error('POSTGRES_SERVER_VERSION_INVALID');
    return String(major);
  } finally {
    await client.end();
  }
}
