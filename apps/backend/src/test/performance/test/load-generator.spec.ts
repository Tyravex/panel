import {
  summarizeDurations,
  validateLoadConfig,
  type LoadConfig,
} from '../load-generator';

const config: LoadConfig = {
  baseUrl: 'http://127.0.0.1:32123/',
  users: [{ cookie: 'access_token=fixture', serviceId: 'fixture-service' }],
  concurrency: 1,
  durationMs: 1000,
  thinkMs: 1000,
};
describe('Load runner boundaries', () => {
  it.each([
    'https://example.com/',
    'http://localhost:3000/',
    'http://127.0.0.1/',
    'http://127.0.0.1:3000/private',
    'http://user:secret@127.0.0.1:3000/',
  ])('refuses unapproved target %s', (baseUrl) => {
    expect(() => validateLoadConfig({ ...config, baseUrl })).toThrow(
      'explicit loopback HTTP port',
    );
  });
  it('requires separate fixture accounts and bounded load', () => {
    expect(() => validateLoadConfig({ ...config, concurrency: 2 })).toThrow(
      'separate account',
    );
    expect(() => validateLoadConfig({ ...config, concurrency: 201 })).toThrow(
      'between 1 and 200',
    );
    expect(() => validateLoadConfig({ ...config, durationMs: 999 })).toThrow(
      'Invalid load duration',
    );
    expect(() => validateLoadConfig({ ...config, thinkMs: 0 })).toThrow(
      'Invalid load duration',
    );
    expect(() =>
      validateLoadConfig({
        ...config,
        users: [config.users[0], config.users[0]],
      }),
    ).toThrow('separate account');
    expect(() => validateLoadConfig(config)).not.toThrow();
  });
  it('calculates client percentiles without changing the samples', () => {
    const samples = [400, 20, 10, 100];
    expect(summarizeDurations(samples)).toEqual({
      count: 4,
      p50Ms: 20,
      p95Ms: 400,
      p99Ms: 400,
      maxMs: 400,
    });
    expect(samples).toEqual([400, 20, 10, 100]);
  });
});
