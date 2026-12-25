import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { postgresTool } from '../postgres-tools';
import { join } from 'node:path';
import { postgresServerMajor } from '@/infrastructure/database/postgres-server-version';

jest.mock('@/infrastructure/database/postgres-server-version', () => ({
  postgresServerMajor: jest.fn(),
}));

jest.mock('node:child_process', () => {
  const { promisify } =
    jest.requireActual<typeof import('node:util')>('node:util');
  const execFile = jest.fn();
  Object.defineProperty(execFile, promisify.custom, {
    value: jest.fn(),
  });
  return { execFile, spawn: jest.fn() };
});

type Execute = (
  executable: string,
  args: string[],
  options: unknown,
) => Promise<{ stdout: string }>;
const execute = (
  execFile as unknown as Record<symbol, jest.MockedFunction<Execute>>
)[promisify.custom];
const database =
  'postgresql://tyravex_test:test-only-password@127.0.0.1:31793/tyravex_integration';

describe('PostgreSQL backup tool selection', () => {
  const previous = process.env;
  beforeEach(() => {
    process.env = { ...previous };
    for (const key of [
      'PANEL_POSTGRES_CONTAINER',
      'PANEL_PG_DUMP_PATH',
      'PANEL_PG_RESTORE_PATH',
      'PANEL_POSTGRES_CLIENTS_ROOT',
      'DOCKER_HOST',
    ])
      delete process.env[key];
    execute.mockReset();
    jest.mocked(postgresServerMajor).mockReset().mockResolvedValue('15');
    execute.mockImplementation((executable, args) => {
      if (executable !== 'docker')
        return Promise.resolve({ stdout: 'PostgreSQL 17' });
      switch (args[0]) {
        case 'context':
          return Promise.resolve({
            stdout: JSON.stringify('unix:///var/run/docker.sock'),
          });
        case 'ps':
          return Promise.resolve({ stdout: 'owned-postgres' });
        case 'inspect':
          return Promise.resolve({
            stdout: JSON.stringify({
              '5432/tcp': [{ HostPort: '31793', HostIp: '127.0.0.1' }],
            }),
          });
        case 'exec':
          return Promise.resolve({ stdout: 'PostgreSQL 15' });
        default:
          throw new Error('Unexpected Docker command');
      }
    });
  });
  afterEach(() => {
    process.env = previous;
  });

  it.each(['pg_dump', 'pg_restore'] as const)(
    'uses the selected database container for %s even when native clients exist',
    async (name) => {
      process.env.PANEL_POSTGRES_CONTAINER = 'owned-postgres';
      const tool = await postgresTool(name, database);
      expect(tool.source).toBe('docker');
      expect(tool.prefix).toEqual([
        'exec',
        '-i',
        '--user',
        'postgres',
        'owned-postgres',
        name,
      ]);
      expect(
        execute.mock.calls.every(([executable]) => executable === 'docker'),
      ).toBe(true);
    },
  );

  it('keeps native discovery when no database container is selected', async () => {
    const tool = await postgresTool('pg_dump', database);
    expect(tool.source).toBe('native');
    expect(tool.environment).toMatchObject({
      PGHOST: '127.0.0.1',
      PGPORT: '31793',
      PGDATABASE: 'tyravex_integration',
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it.each(['pg_dump', 'pg_restore'] as const)(
    'matches %s to the database major when versioned clients are configured',
    async (name) => {
      process.env.PANEL_POSTGRES_CLIENTS_ROOT = '/reviewed/postgresql';
      const tool = await postgresTool(name, database);
      expect(postgresServerMajor).toHaveBeenCalledWith({
        connectionString: database,
      });
      expect(tool.executable).toBe(
        join('/reviewed/postgresql', '15', 'bin', name),
      );
      expect(tool.source).toBe('native');
    },
  );

  it('fails closed instead of substituting a newer client for an unavailable major', async () => {
    process.env.PANEL_POSTGRES_CLIENTS_ROOT = '/reviewed/postgresql';
    execute.mockRejectedValue(new Error('ENOENT'));
    await expect(postgresTool('pg_restore', database)).rejects.toThrow(
      'POSTGRES_TOOL_UNAVAILABLE',
    );
    expect(
      execute.mock.calls.some(([executable]) => executable === 'docker'),
    ).toBe(false);
  });

  it('honors an explicit native restore executable over the container', async () => {
    process.env.PANEL_POSTGRES_CONTAINER = 'owned-postgres';
    process.env.PANEL_PG_RESTORE_PATH = '/reviewed/bin/pg_restore';
    process.env.PANEL_POSTGRES_CLIENTS_ROOT = '/reviewed/postgresql';
    const tool = await postgresTool('pg_restore', database);
    expect(tool).toMatchObject({
      source: 'native',
      executable: '/reviewed/bin/pg_restore',
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(postgresServerMajor).not.toHaveBeenCalled();
  });

  it('does not silently replace an unavailable explicit native executable', async () => {
    process.env.PANEL_POSTGRES_CONTAINER = 'owned-postgres';
    process.env.PANEL_PG_DUMP_PATH = '/missing/pg_dump';
    execute.mockRejectedValue(new Error('ENOENT'));
    await expect(postgresTool('pg_dump', database)).rejects.toThrow(
      'POSTGRES_TOOL_UNAVAILABLE',
    );
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('rejects a selected container that does not publish the target port', async () => {
    process.env.PANEL_POSTGRES_CONTAINER = 'unrelated-postgres';
    const wrongTarget = database.replace(':31793/', ':31794/');
    await expect(postgresTool('pg_restore', wrongTarget)).rejects.toThrow(
      'POSTGRES_CONTAINER_TARGET_MISMATCH',
    );
    expect(execute.mock.calls.some(([, args]) => args[0] === 'exec')).toBe(
      false,
    );
  });

  it('does not apply local container selection to a remote database', async () => {
    process.env.PANEL_POSTGRES_CONTAINER = 'owned-postgres';
    await expect(
      postgresTool(
        'pg_dump',
        database.replace('127.0.0.1', 'database.example.test'),
      ),
    ).rejects.toThrow('POSTGRES_TOOL_UNAVAILABLE');
    expect(execute).not.toHaveBeenCalled();
  });
});
