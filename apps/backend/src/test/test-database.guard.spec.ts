import { requireIntegrationDatabase } from './test-database.guard';

describe('isolated database target guard', () => {
  const keys = [
    'TEST_DATABASE_URL',
    'DATABASE_URL',
    'TYRAVEX_TEST_DATABASE_ACTIVE',
    'TYRAVEX_TEST_POSTGRES_PORT',
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  beforeEach(() => {
    for (const key of keys) delete process.env[key];
  });
  afterAll(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const url = (port: number, database = 'tyravex_integration') =>
    `postgresql://tyravex_test:fixture@127.0.0.1:${port}/${database}?schema=public`;
  it('retains the explicitly configured fixed-port test database', () => {
    process.env.TEST_DATABASE_URL = url(55433);
    expect(requireIntegrationDatabase()).toBe(url(55433));
  });
  it('accepts a disposable port only when explicitly set by the active temporary runner', () => {
    process.env.TEST_DATABASE_URL = url(49195);
    process.env.TYRAVEX_TEST_POSTGRES_PORT = '49195';
    expect(() => requireIntegrationDatabase()).toThrow();
    process.env.TYRAVEX_TEST_DATABASE_ACTIVE = '1';
    expect(requireIntegrationDatabase()).toBe(url(49195));
    process.env.TYRAVEX_TEST_POSTGRES_PORT = '49196';
    expect(() => requireIntegrationDatabase()).toThrow();
  });
  it('rejects the panel database, remote hosts and invalid temporary ports', () => {
    process.env.TYRAVEX_TEST_DATABASE_ACTIVE = '1';
    process.env.TYRAVEX_TEST_POSTGRES_PORT = '49195';
    process.env.TEST_DATABASE_URL = url(49195, 'tyravex');
    expect(() => requireIntegrationDatabase()).toThrow();
    process.env.TEST_DATABASE_URL = url(49195).replace(
      '127.0.0.1',
      'remote.example.com',
    );
    expect(() => requireIntegrationDatabase()).toThrow();
    process.env.TEST_DATABASE_URL = url(49195);
    process.env.TYRAVEX_TEST_POSTGRES_PORT = '5432x';
    expect(() => requireIntegrationDatabase()).toThrow();
  });
  it('never falls back to the application URL or a shared unmarked database', () => {
    process.env.DATABASE_URL = url(55433);
    expect(() => requireIntegrationDatabase()).toThrow();
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;
    expect(() => requireIntegrationDatabase()).toThrow(
      'targets the application database',
    );
  });
});
