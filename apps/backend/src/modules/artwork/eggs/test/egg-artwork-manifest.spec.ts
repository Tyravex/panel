import { pinnedArtworkUrl, validateEggArtwork } from '../egg-artwork-manifest';
describe('Egg artwork declarations', () => {
  const commit = 'a'.repeat(40),
    sha256 = 'b'.repeat(64);
  it('accepts content-addressed repository-relative images', () => {
    expect(() =>
      validateEggArtwork({
        banner: { path: 'artwork/bots/banner.webp', sha256 },
      }),
    ).not.toThrow();
    expect(
      pinnedArtworkUrl(
        {
          url: `https://raw.githubusercontent.com/Tyravex/tyravex-eggs/${commit}/eggs/bot/egg.json`,
          commit,
        },
        'artwork/banner.webp',
      ),
    ).toBe(
      `https://raw.githubusercontent.com/Tyravex/tyravex-eggs/${commit}/artwork/banner.webp`,
    );
  });
  it.each([
    '../secret.png',
    '/root.png',
    'https://example.org/image.png',
    'artwork/../../secret.png',
    'artwork/image.svg',
    'artwork/image.png?token=x',
  ])('rejects unsafe asset path %s', (path) =>
    expect(() => validateEggArtwork({ banner: { path, sha256 } })).toThrow(),
  );
  it.each([
    null,
    {},
    { banner: { path: 'art/image.webp', sha256: 'bad' } },
    { banner: { path: 'art/image.webp', sha256 }, script: true },
  ])('rejects malformed declaration %j', (value) =>
    expect(() => validateEggArtwork(value)).toThrow(),
  );
  it('requires a matching immutable public GitHub provenance', () => {
    expect(() =>
      pinnedArtworkUrl(
        { url: 'https://127.0.0.1/image.json', commit },
        'art/image.png',
      ),
    ).toThrow();
    expect(() =>
      pinnedArtworkUrl(
        {
          url: 'https://raw.githubusercontent.com/org/repo/main/egg.json',
          commit,
        },
        'art/image.png',
      ),
    ).toThrow();
  });
});
