import fixture from './fixtures/arclight-install.json';
import { isServiceInstallPayloadV2 } from '../service-install-v2';
import { arclightArtifact } from '@shared/types';
describe('Arclight service dispatch contract', () => {
  it.each(['neoforge', 'fabric'])(
    'binds %s to its exact profile and runtime',
    (profile) => {
      const value = {
        ...structuredClone(fixture),
        catalog: { ...fixture.catalog, profileId: profile },
        project: {
          ...fixture.project,
          softwareArtifact: arclightArtifact(profile),
        },
      };
      expect(isServiceInstallPayloadV2(value)).toBe(true);
    },
  );
  it('rejects missing/mismatched profiles, low memory and unsupported Java', () => {
    const invalid = [
      { ...fixture, catalog: { ...fixture.catalog, profileId: null } },
      { ...fixture, catalog: { ...fixture.catalog, profileId: 'fabric' } },
      { ...fixture, resources: { ...fixture.resources, memoryMb: 4095 } },
      {
        ...fixture,
        project: { ...fixture.project, javaMajor: 25 },
        catalog: { ...fixture.catalog, runtimeVersion: '25' },
      },
    ];
    for (const value of invalid)
      expect(isServiceInstallPayloadV2(value)).toBe(false);
  });
});
