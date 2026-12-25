import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { postgresServerMajor } from '@/infrastructure/database/postgres-server-version';
const execute = promisify(execFile);
export interface PostgresTool {
  source: 'native' | 'docker';
  executable: string;
  prefix: string[];
  environment: NodeJS.ProcessEnv;
}

export function postgresEnvironment(raw: string): NodeJS.ProcessEnv {
  const url = new URL(raw);
  if (!['postgresql:', 'postgres:'].includes(url.protocol))
    throw new Error('INVALID_BACKUP_DATABASE');
  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGCONNECT_TIMEOUT: '10',
    ...(url.searchParams.get('sslmode')
      ? { PGSSLMODE: url.searchParams.get('sslmode')! }
      : {}),
  };
}
export async function postgresTool(
  name: 'pg_dump' | 'pg_restore',
  raw: string,
): Promise<PostgresTool> {
  const configured =
    process.env[
      name === 'pg_dump' ? 'PANEL_PG_DUMP_PATH' : 'PANEL_PG_RESTORE_PATH'
    ];
  const root = process.env.PANEL_POSTGRES_CLIENTS_ROOT;
  const managedVersion =
    root && !configured && !process.env.PANEL_POSTGRES_CONTAINER;
  let executable = configured || name;
  // An explicitly selected database container supplies matching client tools.
  // A configured native tool path remains an intentional operator override.
  if (configured || !process.env.PANEL_POSTGRES_CONTAINER) {
    try {
      if (managedVersion) {
        const major = await postgresServerMajor({ connectionString: raw });
        executable = join(root, major, 'bin', name);
      }
      await execute(executable, ['--version'], {
        timeout: 5000,
        maxBuffer: 8192,
        windowsHide: true,
      });
      return {
        source: 'native',
        executable,
        prefix: [],
        environment: postgresEnvironment(raw),
      };
    } catch {
      if (configured || managedVersion)
        throw new Error('POSTGRES_TOOL_UNAVAILABLE');
    }
  }
  const url = new URL(raw);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname))
    throw new Error('POSTGRES_TOOL_UNAVAILABLE');
  const context = await execute(
    'docker',
    ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'],
    { timeout: 5000, maxBuffer: 8192, windowsHide: true },
  );
  const endpoint: unknown = JSON.parse(context.stdout.trim());
  if (
    typeof endpoint !== 'string' ||
    !/^(unix|npipe):\/\//.test(endpoint) ||
    (process.env.DOCKER_HOST &&
      !/^(unix|npipe):\/\//.test(process.env.DOCKER_HOST))
  )
    throw new Error('LOCAL_DOCKER_REQUIRED');
  const port = url.port || '5432';
  const listed = await execute(
    'docker',
    ['ps', '--filter', `publish=${port}`, '--format', '{{.Names}}'],
    { timeout: 5000, maxBuffer: 8192, windowsHide: true },
  );
  const names = listed.stdout.trim().split(/\r?\n/).filter(Boolean);
  const container =
    process.env.PANEL_POSTGRES_CONTAINER ||
    (names.length === 1 ? names[0] : '');
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(container))
    throw new Error('POSTGRES_CONTAINER_REQUIRED');
  const inspected = await execute(
    'docker',
    ['inspect', '--format', '{{json .NetworkSettings.Ports}}', container],
    { timeout: 5000, maxBuffer: 8192, windowsHide: true },
  );
  const ports = JSON.parse(inspected.stdout) as Record<
    string,
    { HostPort?: string; HostIp?: string }[] | null
  >;
  if (
    !ports['5432/tcp']?.some(
      (binding) =>
        binding.HostPort === port &&
        ['127.0.0.1', '0.0.0.0', '::', '::1'].includes(binding.HostIp ?? ''),
    )
  )
    throw new Error('POSTGRES_CONTAINER_TARGET_MISMATCH');
  await execute(
    'docker',
    ['exec', '--user', 'postgres', container, name, '--version'],
    { timeout: 5000, maxBuffer: 8192, windowsHide: true },
  );
  return {
    source: 'docker',
    executable: 'docker',
    prefix: ['exec', '-i', '--user', 'postgres', container, name],
    environment: { ...process.env },
  };
}
export function runPostgres(tool: PostgresTool, args: string[]) {
  return spawn(tool.executable, [...tool.prefix, ...args], {
    env: tool.environment,
    windowsHide: true,
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}
export function postgresDatabaseArgs(tool: PostgresTool, raw: string) {
  if (tool.source === 'native') return [];
  const url = new URL(raw);
  return [
    '--username',
    decodeURIComponent(url.username),
    '--dbname',
    decodeURIComponent(url.pathname.slice(1)),
  ];
}
