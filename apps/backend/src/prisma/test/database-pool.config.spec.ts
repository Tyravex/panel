import { databasePoolConfig } from '../database-pool.config';

describe('Database pool configuration', () => {
  it('sets a finite connection wait and conservative per-process defaults', () => {
    expect(databasePoolConfig({})).toEqual({
      connectionString: undefined,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
  });
  it('accepts explicit limits', () => {
    expect(
      databasePoolConfig({
        DATABASE_POOL_MAX: '4',
        DATABASE_POOL_CONNECTION_TIMEOUT_MS: '1200',
        DATABASE_POOL_IDLE_TIMEOUT_MS: '6000',
      }),
    ).toMatchObject({
      max: 4,
      connectionTimeoutMillis: 1200,
      idleTimeoutMillis: 6000,
    });
  });
  it.each(['', '0', '-1', '1.5', 'Infinity', '101', '10 ', 'secret'])(
    'rejects invalid pool size %j',
    (value) => {
      expect(() => databasePoolConfig({ DATABASE_POOL_MAX: value })).toThrow(
        'DATABASE_POOL_MAX must be an integer',
      );
    },
  );
  it('rejects connection waits outside the supported range', () => {
    expect(() =>
      databasePoolConfig({ DATABASE_POOL_CONNECTION_TIMEOUT_MS: '99' }),
    ).toThrow('DATABASE_POOL_CONNECTION_TIMEOUT_MS');
    expect(() =>
      databasePoolConfig({ DATABASE_POOL_IDLE_TIMEOUT_MS: '600001' }),
    ).toThrow('DATABASE_POOL_IDLE_TIMEOUT_MS');
  });
});
