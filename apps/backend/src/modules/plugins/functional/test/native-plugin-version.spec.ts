import {
  acceptedNativePluginVersions,
  supportsNativePluginVersion,
} from '../native-plugin-version';

describe('reviewed native version compatibility', () => {
  it('accepts only the current release unless reviewed sources explicitly retain an earlier release', () => {
    const manifest = { version: '0.1.1' };
    expect(supportsNativePluginVersion(manifest, '0.1.1')).toBe(true);
    expect(supportsNativePluginVersion(manifest, '0.1.0')).toBe(false);
    expect(
      supportsNativePluginVersion(
        { ...manifest, compatibleInstalledVersions: ['0.1.0'] },
        '0.1.0',
      ),
    ).toBe(true);
    expect(
      supportsNativePluginVersion(
        { ...manifest, compatibleInstalledVersions: ['0.1.0'] },
        '99.0.0',
      ),
    ).toBe(false);
  });

  it('does not trust future, malformed or repeated compatibility declarations', () => {
    expect(
      acceptedNativePluginVersions({
        version: '0.1.1',
        compatibleInstalledVersions: [
          '0.1.0',
          '0.1.1',
          '0.1.0',
          '99.0.0',
          'not-a-version',
        ],
      }),
    ).toEqual(['0.1.1', '0.1.0']);
    expect(acceptedNativePluginVersions({ version: 'invalid' })).toEqual([]);
  });
});
