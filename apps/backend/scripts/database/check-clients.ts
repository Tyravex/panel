import 'dotenv/config';
import {
  DatabaseNativeTools,
  databaseToolNames,
} from '../../src/modules/services/databases/backups/database-native-tools';
import { postgresTool } from '../../src/modules/system-settings/backups/postgres-tools';

async function main() {
  const tools = new DatabaseNativeTools();
  let missing = false;
  const engines = ['postgresql', 'mysql', 'mariadb', 'mongodb'];
  for (const engine of engines) {
    const state = await tools.available(engine);
    const names = databaseToolNames(engine);
    console.log(
      `${engine}: export=${state.backup ? 'ready' : 'missing'}, restore=${state.restore ? 'ready' : 'missing'}`,
    );
    if (!state.backup || !state.restore) {
      missing = true;
      console.log(
        `  Install ${names.join(' and ')} on the backend host, or configure ${names.map((name) => `SERVICE_DATABASE_${name.toUpperCase().replace(/-/g, '_')}_PATH`).join(' / ')}.`,
      );
    }
  }
  if (process.env.DATABASE_URL) {
    const clients = await Promise.allSettled(
      ['pg_dump', 'pg_restore'].map((name) =>
        postgresTool(
          name as 'pg_dump' | 'pg_restore',
          process.env.DATABASE_URL!,
        ),
      ),
    );
    const ready = clients.every((client) => client.status === 'fulfilled');
    missing ||= !ready;
    console.log(`panel backup clients: ${ready ? 'ready' : 'missing'}`);
    if (!ready)
      console.log(
        '  Configure PANEL_PG_DUMP_PATH / PANEL_PG_RESTORE_PATH, or PANEL_POSTGRES_CLIENTS_ROOT for server-matched clients.',
      );
  } else
    console.log('panel backup clients: not checked (DATABASE_URL is unset)');
  // This command probes executables and optionally reads the PostgreSQL server version.
  // It never creates an archive, restores data or prints connection strings/passwords.
  process.exitCode = missing ? 1 : 0;
}
void main().catch(() => {
  console.error(
    'Client checks failed. Check executable paths and backend configuration; credentials are not printed.',
  );
  process.exitCode = 1;
});
