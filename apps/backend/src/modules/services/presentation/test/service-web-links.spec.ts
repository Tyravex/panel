import { serviceWebLinks } from '@shared/types';

describe('Explicit service card links', () => {
  it('normalizes configured URLs without inventing endpoints', () => {
    expect(serviceWebLinks([])).toEqual([]);
    expect(
      serviceWebLinks([
        { kind: 'panel', url: 'https://bot.example.com' },
        { kind: 'map', url: 'https://map.example.com/#world' },
      ]),
    ).toEqual([
      { kind: 'panel', url: 'https://bot.example.com/' },
      { kind: 'map', url: 'https://map.example.com/#world' },
    ]);
  });
  it.each([
    'javascript:alert(1)',
    'data:text/html,example',
    'ftp://example.com',
    'https://name:password@example.com',
    'https://example.com/?token=secret',
    '//example.com',
    'https://exam\nple.com',
  ])('rejects unsafe or secret-bearing URLs: %s', (url) => {
    expect(serviceWebLinks([{ kind: 'panel', url }])).toBeNull();
  });
  it('rejects unknown kinds, extra fields and duplicate link types', () => {
    expect(
      serviceWebLinks([{ kind: 'rcon', url: 'https://example.com' }]),
    ).toBeNull();
    expect(
      serviceWebLinks([
        { kind: 'map', url: 'https://example.com', enabled: true },
      ]),
    ).toBeNull();
    expect(
      serviceWebLinks([
        { kind: 'panel', url: 'https://one.example.com' },
        { kind: 'panel', url: 'https://two.example.com' },
      ]),
    ).toBeNull();
  });
});
