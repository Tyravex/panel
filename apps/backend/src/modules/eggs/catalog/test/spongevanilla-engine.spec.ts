import fixture from '../../test/fixtures/catalog-v2/spongevanilla.json';
import { adaptMinecraftEgg } from '../minecraft-egg.adapter';

describe('SpongeVanilla catalog execution identity', () => {
  it('uses the accepted Minecraft contract, Java 25 and managed TCP', () => {
    const egg = adaptMinecraftEgg(fixture);
    expect(egg.catalog?.minecraft?.engine).toBe('spongevanilla');
    expect(egg.catalog?.defaultVersion).toBe('25');
    expect(egg.catalog?.versions.map((row) => row.version)).toEqual(['25']);
    expect(egg.resources.memoryMb).toBe(2048);
    expect(egg.catalog?.minecraft?.versions.allowlist).toEqual(['26.4.1']);
  });
  it('rejects changed execution arguments and unrelated engine identity', () => {
    expect(() =>
      adaptMinecraftEgg({
        ...fixture,
        lifecycle: {
          start: { executable: 'java', args: ['-jar', 'other.jar'] },
        },
      }),
    ).toThrow();
    expect(() =>
      adaptMinecraftEgg({
        ...fixture,
        metadata: { ...fixture.metadata, id: 'tyravex.minecraft.java.forge' },
      }),
    ).toThrow();
  });
});
