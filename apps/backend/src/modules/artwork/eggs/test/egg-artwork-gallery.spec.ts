import { eggArtworkEntries } from '../egg-artwork-entries';
import { validateEggArtwork } from '../egg-artwork-manifest';

const image = { path: 'artwork/grass.png', sha256: 'a'.repeat(64) };
const second = { path: 'artwork/creeper.png', sha256: 'b'.repeat(64) };
const grass = { id: 'grass', name: 'Grass', image };
describe('Egg icon gallery', () => {
  it('keeps alternate banners in one Egg and retains only one default', () => {
    const entries = eggArtworkEntries('Game', {
      banner: image,
      banners: [grass, { id: 'alternate', name: 'Alternate', image: second }],
    });
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.isDefault)).toEqual([true, false]);
    expect(entries[1]).toMatchObject({
      bannerId: 'alternate',
      artwork: { banner: second },
    });
    expect(entries[1].iconId).toBeUndefined();
  });
  it('rejects duplicate, excessive and unsafe banner alternatives', () => {
    for (const banners of [
      [grass, grass],
      Array.from({ length: 9 }, () => grass),
      [{ ...grass, image: { ...image, path: '../secret.png' } }],
    ])
      expect(() => validateEggArtwork({ banners })).toThrow(
        'INVALID_EGG_ARTWORK',
      );
  });
  it('accepts gallery-only manifests and assigns a single automatic default', () => {
    const entries = eggArtworkEntries('Minecraft', {
      icons: [grass, { id: 'creeper', name: 'Creeper', image: second }],
    });
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.isDefault)).toEqual([true, false]);
    expect(entries.map((entry) => entry.iconId)).toEqual(['grass', 'creeper']);
  });
  it('does not duplicate the default icon or turn gallery entries into profiles', () => {
    const entries = eggArtworkEntries('Minecraft', {
      icon: image,
      icons: [grass, { id: 'creeper', name: 'Creeper', image: second }],
    });
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      name: 'Minecraft',
      isDefault: true,
      sortOrder: 0,
    });
    expect(entries[1]).toMatchObject({
      iconId: 'creeper',
      artwork: { icon: second },
      isDefault: false,
    });
  });
  it.each(
    [
      [],
      Array.from({ length: 33 }, () => grass),
      [grass, grass],
      [{ ...grass, image: { ...image, path: '../private.png' } }],
      [{ ...grass, id: '../escape' }],
      [{ ...grass, name: '  ' }],
      [{ ...grass, extra: true }],
      [{ ...grass, name: 'invalid\u0000name' }],
    ].map((icons: unknown) => ({ icons })),
  )(
    'rejects unsafe, duplicate or oversized gallery declarations',
    ({ icons }) => {
      expect(() => validateEggArtwork({ icons })).toThrow(
        'INVALID_EGG_ARTWORK',
      );
    },
  );
});
