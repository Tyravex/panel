import {
  assertTrustedCookieMutation,
  type CookieMutationRequest,
} from '../cookie-mutation-origin.policy';

const trusted = ['https://panel.example.test', 'http://localhost:5173'];
const check = (
  headers: CookieMutationRequest['headers'],
  cookies?: Record<string, unknown>,
) => assertTrustedCookieMutation({ headers, cookies }, trusted);
describe('Cookie mutation origin policy', () => {
  it.each(trusted)('accepts the exact configured frontend %s', (origin) => {
    expect(() =>
      check({
        origin,
        cookie: 'access_token=fixture',
        'sec-fetch-site': 'cross-site',
      }),
    ).not.toThrow();
  });
  it.each([
    'null',
    'https://customer.example.test',
    'https://panel.example.test.evil.test',
    'http://panel.example.test',
    'https://panel.example.test/',
    'http://localhost:3000',
    'http://localhost:5173@evil.test',
  ])(
    'rejects untrusted or non-canonical Origin %s even with browser metadata or a Bearer header',
    (origin) => {
      expect(() =>
        check({
          origin,
          'sec-fetch-site': 'same-origin',
          authorization: 'Bearer fixture',
        }),
      ).toThrow('MUTATION_ORIGIN_NOT_ALLOWED');
    },
  );
  it('allows browser-supplied same-origin metadata when Origin is omitted', () => {
    expect(() =>
      check({
        cookie: 'access_token=fixture',
        'sec-fetch-site': 'same-origin',
      }),
    ).not.toThrow();
  });
  it.each(['same-site', 'cross-site', 'none', 'unknown'])(
    'does not trust %s Fetch Metadata without Origin',
    (site) => {
      expect(() =>
        check({ 'sec-fetch-site': site, authorization: 'Bearer fixture' }),
      ).toThrow('MUTATION_ORIGIN_NOT_ALLOWED');
    },
  );
  it('permits a non-browser Bearer client without Origin or Fetch Metadata', () => {
    expect(() => check({ authorization: 'Bearer fixture' })).not.toThrow();
    expect(() =>
      check({ authorization: 'Bearer fixture', cookie: 'preferences=compact' }),
    ).not.toThrow();
  });
  it('does not let a Bearer header override the cookie extractor precedence', () => {
    expect(() =>
      check({
        cookie: 'preferences=compact; access_token=fixture',
        authorization: 'Bearer dummy',
      }),
    ).toThrow('MUTATION_ORIGIN_NOT_ALLOWED');
    expect(() =>
      check({ authorization: 'Bearer dummy' }, { access_token: 'fixture' }),
    ).toThrow('MUTATION_ORIGIN_NOT_ALLOWED');
    expect(() => check({ cookie: 'access_token=' })).toThrow(
      'MUTATION_ORIGIN_NOT_ALLOWED',
    );
    expect(() => check({})).toThrow('MUTATION_ORIGIN_NOT_ALLOWED');
  });
  it('rejects multiple Origin or metadata header values', () => {
    expect(() =>
      check({
        origin: ['https://panel.example.test', 'https://customer.example.test'],
      } as unknown as CookieMutationRequest['headers']),
    ).toThrow();
    expect(() =>
      check({
        'sec-fetch-site': ['same-origin', 'same-site'],
      } as unknown as CookieMutationRequest['headers']),
    ).toThrow();
  });
});
