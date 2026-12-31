import raw from './fixtures/catalog-v2/powernukkitx.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('PowerNukkitX Bedrock boundary', () => {
  const recipe = nativeArchiveRecipe('tyravex.powernukkitx.vanilla')!;
  it('adapts fixed native JAR and dual protocol allocation; requires explicit license acceptance', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe(
      'native-archive',
    );
    expect(recipe.ports.map((p) => p.protocol)).toEqual(['tcp', 'udp']);
    expect(recipe.artifact.mainClass).toBe('org.powernukkitx.JarStart');
    expect(recipe.stopCommand).toBe('stop');
    expect(() => nativeArchiveEnvironment(recipe, {})).toThrow(
      'NATIVE_GAME_CONFIGURATION_INVALID',
    );
    expect(
      nativeArchiveEnvironment(recipe, { ACCEPT_LICENSE: 'true' }).MAX_PLAYERS,
    ).toBe('20');
  });
  it('rejects altered entrypoint, digest, port and environment', () => {
    for (const change of [
      (e: typeof raw) => e.provisioning.artifact.bytes++,
      (e: typeof raw) => e.lifecycle.start.args.push('--port=1'),
      (e: typeof raw) => (e.network.ports[1].containerPort = 1),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      { ACCEPT_LICENSE: 'yes' },
      { ACCEPT_LICENSE: 'true', MAX_PLAYERS: '65' },
      { ACCEPT_LICENSE: 'true', PORT: '1' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
});
