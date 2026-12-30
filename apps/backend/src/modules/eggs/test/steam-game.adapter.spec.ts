import fixture_half_life_2_deathmatch from './fixtures/catalog-v2/half-life-2-deathmatch.json';
import fixture_archean from './fixtures/catalog-v2/archean.json';
import fixture_dont_starve_together from './fixtures/catalog-v2/dont-starve-together.json';
import fixture_citadel_forged_with_fire from './fixtures/catalog-v2/citadel-forged-with-fire.json';
import fixture_fistful_of_frags from './fixtures/catalog-v2/fistful-of-frags.json';
import fixture_arma_reforger from './fixtures/catalog-v2/arma-reforger.json';
import fixture_counter_strike_source from './fixtures/catalog-v2/counter-strike-source.json';
import cs16 from './fixtures/catalog-v2/counter-strike-1-6-vanilla.json';
import raw from './fixtures/catalog-v2/aapg.json';
import colony from './fixtures/catalog-v2/colony-survival.json';
import avorion from './fixtures/catalog-v2/avorion.json';
import barotrauma from './fixtures/catalog-v2/barotrauma.json';
import palworld from './fixtures/catalog-v2/palworld.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggManifest } from '../egg-manifest.validator';
import {
  steamGameEnvironment,
  steamGameNetwork,
  steamGameRecipe,
} from '@shared/types';
import {
  networkBindings,
  networkBlockers,
} from '@/modules/node-network/service-network.policy';

describe('Reviewed native Steam recipes', () => {
  it('retains the vendor DST range and rejects widening or removing it', () => {
    const manifest = adaptRepositoryEgg(fixture_dont_starve_together);
    expect(manifest.network?.primaryPortRange).toEqual({
      minimum: 10998,
      maximum: 11018,
    });
    for (const range of [
      undefined,
      { minimum: 1024, maximum: 65533 },
      { minimum: 10998, maximum: 11019 },
    ]) {
      const invalid = structuredClone(manifest);
      invalid.network!.primaryPortRange = range;
      expect(() => validateEggManifest(invalid)).toThrow('INVALID_EGG_NETWORK');
    }
    const requirements = steamGameNetwork(steamGameRecipe(manifest.id)!);
    expect(
      networkBindings(
        requirements,
        { nodeId: 'node', protocol: 'udp', hostPort: 32170 },
        [],
        'node',
      ),
    ).toEqual([]);
  });
  it('requires an owner token for online DST and preserves its fixed stop command', () => {
    const dst = steamGameRecipe('tyravex.dontstarvetogether.vanilla')!;
    expect(steamGameEnvironment(dst, {}).LAN_ONLY).toBe('true');
    const invalidValues: Record<string, string>[] = [
      { LAN_ONLY: 'false' },
      { CLUSTER_TOKEN: 'invalid token' },
      { CLUSTER_TOKEN: 'ą' },
    ];
    for (const values of invalidValues)
      expect(() => steamGameEnvironment(dst, values)).toThrow(
        'STEAM_GAME_CONFIGURATION_INVALID',
      );
    expect(
      steamGameEnvironment(dst, {
        LAN_ONLY: 'false',
        CLUSTER_TOKEN: 'pds-g^TEST^dummy-test-token',
      }).LAN_ONLY,
    ).toBe('false');
    expect(dst.stopCommand).toBe('c_shutdown()');
  });
  it.each([
    raw,
    colony,
    avorion,
    barotrauma,
    palworld,
    cs16,
    fixture_counter_strike_source,
    fixture_arma_reforger,
    fixture_fistful_of_frags,
    fixture_citadel_forged_with_fire,
    fixture_dont_starve_together,
    fixture_archean,
    fixture_half_life_2_deathmatch,
  ])('imports each reviewed recipe through the public adapter', (source) => {
    expect(() => validateEggManifest(adaptRepositoryEgg(source))).not.toThrow();
  });
  it('imports Colony Survival with its bounded player setting and dedicated port group', () => {
    const manifest = adaptRepositoryEgg(colony);
    expect(() => validateEggManifest(manifest)).not.toThrow();
    expect(manifest.id).toBe('tyravex.colonysurvival.vanilla');
    const recipe = steamGameRecipe(manifest.id)!;
    expect(manifest.network).toEqual(steamGameNetwork(recipe));
    expect(steamGameEnvironment(recipe, {}).MAX_PLAYERS).toBe('10');
    for (const MAX_PLAYERS of ['0', '33', '1;id'])
      expect(() => steamGameEnvironment(recipe, { MAX_PLAYERS })).toThrow();
  });
  const recipe = steamGameRecipe('tyravex.americasarmy.provinggrounds')!;
  it('imports the catalog entry as a validated, managed-port recipe', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(() => validateEggManifest(manifest)).not.toThrow();
    expect(manifest.catalog?.startup).toEqual({
      mode: 'steam-game',
      entrypoint: recipe.binary,
    });
    expect(manifest.network).toEqual(steamGameNetwork(recipe));
  });
  it.each([
    ['provisioning', { ...raw.provisioning, appId: 1 }],
    ['provisioning', { ...raw.provisioning, login: 'account' }],
    ['runtime', { ...raw.runtime, reference: 'untrusted:latest' }],
    [
      'lifecycle',
      { start: { executable: '/bin/sh', args: ['-c', 'echo injected'] } },
    ],
    [
      'network',
      { ports: [{ name: 'game', protocol: 'tcp', containerPort: 22 }] },
    ],
    ['variables', [{ name: 'PORT', type: 'string', required: false }]],
  ])('rejects catalog overrides of %s', (field, value) => {
    expect(() => adaptRepositoryEgg({ ...raw, [field]: value })).toThrow();
  });
  it('rejects a missing or overridden GoldSrc shutdown command', () => {
    for (const stopCommand of [
      undefined,
      'kill',
      'quit; touch /tmp/untrusted',
    ]) {
      expect(() =>
        adaptRepositoryEgg({
          ...cs16,
          provisioning: { ...cs16.provisioning, stopCommand },
        }),
      ).toThrow();
    }
  });
  it('uses defaults and treats server-name punctuation as data', () => {
    expect(steamGameEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex',
    });
    expect(
      steamGameEnvironment(recipe, { SERVER_NAME: 'Friends; $(id)' }),
    ).toEqual({ SERVER_NAME: 'Friends; $(id)' });
  });
  it.each<Record<string, string>>([
    { PORT: '22' },
    { SERVER_NAME: 'name\nPORT=22' },
    { SERVER_NAME: '\u0105'.repeat(51) },
  ])('rejects invalid environment %j', (values) => {
    expect(() => steamGameEnvironment(recipe, values)).toThrow(
      'STEAM_GAME_CONFIGURATION_INVALID',
    );
  });
  it('reserves the entire UDP group and advertises the actual allocated ports', () => {
    const primary = { nodeId: 'n1', protocol: 'udp', hostPort: 32000 };
    const reservations = recipe.ports.slice(1).map((port) => ({
      ...primary,
      hostPort: primary.hostPort + port.hostOffset,
      label: port.name,
    }));
    const requirements = steamGameNetwork(recipe);
    expect(
      networkBlockers(requirements, '127.0.0.1', primary, reservations, 'n1'),
    ).toEqual([]);
    expect(
      networkBindings(requirements, primary, reservations, 'n1').map(
        (binding) => [binding.hostPort, binding.containerPort],
      ),
    ).toEqual([
      [32000, 32000],
      [32001, 32001],
      [32002, 32002],
    ]);
    expect(
      networkBlockers(
        requirements,
        '127.0.0.1',
        primary,
        reservations.slice(1),
        'n1',
      ),
    ).toEqual(['NETWORK_PORT_GROUP_REQUIRED']);
    expect(
      networkBlockers(
        requirements,
        '127.0.0.1',
        primary,
        reservations,
        'another-node',
      ),
    ).toEqual(['NETWORK_PORT_GROUP_REQUIRED']);
  });
});
