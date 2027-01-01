import raw from './fixtures/catalog-v2/holdfast-naw.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  buildInstallCatalog,
  resolveEggSelection,
  startup,
} from '../catalog/egg-catalog-options';
describe('Holdfast reviewed native profiles', () => {
  const recipe = steamGameRecipe('tyravex.holdfast.vanilla')!;
  it('adapts both selectable profiles without accepting catalog executable code', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(recipe.appId).toBe(1424230);
    expect(recipe.binary).toBe('Holdfast NaW');
    expect(manifest.catalog?.defaultProfile).toBe('nations');
    expect(manifest.catalog?.profiles.map((p) => p.id)).toEqual([
      'nations',
      'frontlines',
    ]);
    expect(
      resolveEggSelection(manifest, { profileId: 'frontlines' }).profileId,
    ).toBe('frontlines');
    expect(
      buildInstallCatalog(manifest, { profileId: 'frontlines' })?.profileId,
    ).toBe('frontlines');
    expect(
      steamGameNetwork(recipe).ports.map((p) => [p.protocol, p.hostOffset]),
    ).toEqual([
      ['udp', 0],
      ['udp', 1],
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.args.join(' ')).not.toMatch(
      /\{\{env:(JOIN_PASSWORD|ADMIN_PASSWORD)/,
    );
  });
  it('allows the exact reviewed Steam name without broadening native entrypoints', () => {
    expect(() =>
      startup({ mode: 'steam-game', entrypoint: 'Holdfast NaW' }),
    ).not.toThrow();
    for (const entrypoint of [
      'Another Binary',
      ' Holdfast NaW',
      'Holdfast NaW ',
      'Holdfast NaW;id',
      '../Holdfast NaW',
    ]) {
      expect(() => startup({ mode: 'steam-game', entrypoint })).toThrow();
    }
    expect(() =>
      startup({ mode: 'native-game', entrypoint: 'Holdfast NaW' }),
    ).toThrow();
  });
  it('rejects unknown profiles, replacement provisioning and unsafe private text values', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(() =>
      resolveEggSelection(manifest, { profileId: '../outside' }),
    ).toThrow();
    const invalidValues: Record<string, string>[] = [
      { SERVER_NAME: 'Name ' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { ADMIN_PASSWORD: 'short' },
      { SERVER_REGION: 'unknown' },
      { PROFILE_ID: 'frontlines' },
    ];
    for (const values of invalidValues)
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['profiles', 'app', 'arguments', 'port']) {
      const copy = structuredClone(raw);
      if (kind === 'profiles') copy.profiles[0].id = 'unreviewed';
      else if (kind === 'app') copy.provisioning.appId = 589290;
      else if (kind === 'arguments')
        copy.lifecycle.start.args.push('-serverConfigFilePath');
      else copy.network.ports[1].containerPort = 8700;
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
