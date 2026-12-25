import type { ArtworkChoice } from '@shared/types';
import {
  resolveServiceArtwork,
  serviceArtworkTargets,
  sourceArtworkTargetKey,
  artworkMatchesTargets,
} from '../artwork-resolution';
const choice = (
  id: string,
  targetKind: string,
  patch: Partial<ArtworkChoice> = {},
): ArtworkChoice => ({
  id,
  targetKind,
  targetKey: 'target',
  name: id,
  bannerAssetId: null,
  iconAssetId: null,
  isEnabled: true,
  isDefault: true,
  sortOrder: 0,
  version: 1,
  ...patch,
});
describe('Egg artwork inheritance', () => {
  it('shares repository artwork across versions, preferring the latest and preserving administrator overrides', () => {
    const targets = serviceArtworkTargets({
      id: 'service',
      categoryId: 'bots',
      egg: { repositoryId: 'repo', key: 'bot', version: '1.0.0' },
    });
    const old = choice('old', 'EGG_SOURCE', {
      targetKey: sourceArtworkTargetKey('repo', 'bot', '1.0.0'),
    });
    const latest = choice('latest', 'EGG_SOURCE', {
      targetKey: sourceArtworkTargetKey('repo', 'bot', '1.2.1'),
    });
    const foreign = choice('foreign', 'EGG_SOURCE', {
      targetKey: sourceArtworkTargetKey('other-repo', 'bot', '9.0.0'),
    });
    const eligible = [old, latest, foreign].filter((item) =>
      artworkMatchesTargets(item, targets),
    );
    expect(eligible).toHaveLength(2);
    expect(resolveServiceArtwork(eligible, null).effective?.id).toBe('latest');
    const manual = choice('manual', 'EGG', { targetKey: '["repo","bot"]' });
    expect(
      resolveServiceArtwork([...eligible, manual], null).effective?.id,
    ).toBe('manual');
  });
  it('does not expose artwork from a different application profile', () => {
    const targets = serviceArtworkTargets({
      id: 's',
      categoryId: 'bots',
      egg: { repositoryId: 'repo', key: 'bot', version: '1.0.0' },
      eggConfiguration: { profileId: 'first' },
    });
    expect(
      artworkMatchesTargets(
        {
          targetKind: 'PROFILE_SOURCE',
          targetKey: sourceArtworkTargetKey('repo', 'bot', '2.0.0', 'second'),
        },
        targets,
      ),
    ).toBe(false);
  });
  it('prefers explicit user choice and inherits its missing channel independently', () => {
    const result = resolveServiceArtwork(
      [
        choice('egg', 'EGG_SOURCE', {
          bannerAssetId: 'banner',
          iconAssetId: 'icon',
        }),
        choice('selected', 'CATEGORY', { bannerAssetId: 'selected-banner' }),
      ],
      'selected',
    );
    expect(result.effective).toMatchObject({
      id: 'selected',
      bannerAssetId: 'selected-banner',
      iconAssetId: 'icon',
    });
    expect(result.defaultChoice?.id).toBe('egg');
  });
  it('prefers profile before Egg, and manual defaults before repository defaults', () => {
    const result = resolveServiceArtwork(
      [
        choice('source', 'EGG_SOURCE'),
        choice('manual', 'EGG'),
        choice('profile', 'PROFILE_SOURCE'),
      ],
      null,
    );
    expect(result.effective?.id).toBe('profile');
    expect(
      resolveServiceArtwork(
        result.choices.filter((item) => item.id !== 'profile'),
        null,
      ).effective?.id,
    ).toBe('manual');
  });
  it('does not override a source default with an unselected non-default variant', () => {
    expect(
      resolveServiceArtwork(
        [
          choice('variant', 'EGG', { isDefault: false }),
          choice('source', 'EGG_SOURCE'),
        ],
        null,
      ).effective?.id,
    ).toBe('source');
    expect(
      resolveServiceArtwork(
        [
          choice('off', 'EGG', { isEnabled: false }),
          choice('source', 'EGG_SOURCE'),
        ],
        'off',
      ).effective?.id,
    ).toBe('source');
  });
  it('isolates source graphics by Egg version and repository', () => {
    expect(sourceArtworkTargetKey('repo', 'bot', '1.0.0')).not.toBe(
      sourceArtworkTargetKey('repo', 'bot', '2.0.0'),
    );
    const targets = serviceArtworkTargets({
      id: 'service',
      categoryId: 'bots',
      egg: { repositoryId: 'repo', key: 'bot', version: '1.0.0' },
      eggConfiguration: { profileId: 'app' },
    });
    expect(targets).toContainEqual({
      targetKind: 'PROFILE_SOURCE',
      targetKey: sourceArtworkTargetKey('repo', 'bot', '1.0.0', 'app'),
    });
  });
  it('uses the manifest default profile when no explicit application profile is saved', () => {
    expect(
      serviceArtworkTargets({
        id: 'service',
        categoryId: 'bots',
        egg: {
          repositoryId: 'repo',
          key: 'bot',
          version: '1.0.0',
          manifest: { catalog: { defaultProfile: 'app' } },
        },
      }),
    ).toContainEqual({
      targetKind: 'PROFILE_SOURCE',
      targetKey: sourceArtworkTargetKey('repo', 'bot', '1.0.0', 'app'),
    });
  });
});
