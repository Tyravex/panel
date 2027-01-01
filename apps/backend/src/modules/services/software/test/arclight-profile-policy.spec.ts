import { arclightArtifact } from '@shared/types';
import { assertArclightProfileTransition } from '../arclight-profile-policy';
describe('Arclight loader data migration policy', () => {
  it('requires reset when a manually replaced hybrid loader has no verified source profile', () => {
    expect(() =>
      assertArclightProfileTransition(
        undefined,
        arclightArtifact('fabric'),
        true,
      ),
    ).toThrow('SOFTWARE_MODDED_WORLD_REQUIRES_RESET');
  });
  it('requires an explicit destructive reset for both loader switch directions', () => {
    for (const [from, to] of [
      ['neoforge', 'fabric'],
      ['fabric', 'neoforge'],
    ]) {
      expect(() =>
        assertArclightProfileTransition(
          arclightArtifact(from)!,
          arclightArtifact(to),
          true,
        ),
      ).toThrow('SOFTWARE_MODDED_WORLD_REQUIRES_RESET');
      expect(() =>
        assertArclightProfileTransition(
          arclightArtifact(from)!,
          arclightArtifact(to),
          false,
        ),
      ).not.toThrow();
    }
  });
  it('permits keeping data when reinstalling the same reviewed loader', () => {
    for (const profile of ['neoforge', 'fabric'])
      expect(() =>
        assertArclightProfileTransition(
          arclightArtifact(profile)!,
          arclightArtifact(profile),
          true,
        ),
      ).not.toThrow();
  });
});
