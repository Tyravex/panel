import type { EggRepositoryPreview, PanelBuild } from '@shared/types';
import {
  applyEggPanelRequirement,
  readEggMinimumPanelVersion,
} from '../egg-panel-compatibility';

describe('Egg panel release requirements', () => {
  const build = (
    version: string,
    channel: PanelBuild['channel'] = 'prerelease',
  ): PanelBuild => ({ version, channel, commit: null, builtAt: null });
  const entry = (): EggRepositoryPreview['entries'][number] => ({
    path: 'egg.json',
    key: 'sample',
    version: '1.0.0',
    manifest: null,
    state: 'NEW',
    minPanelVersion: '1.0.0-rc.10',
  });

  it.each(['1.0.0-rc.9', '1.0.0-beta.99', '0.9.9', 'unknown'])(
    'blocks older or unidentified release %s',
    (version) => {
      const row = entry();
      applyEggPanelRequirement(row, build(version));
      expect(row).toMatchObject({
        state: 'UNSUPPORTED',
        panelCompatibility: 'UPDATE_REQUIRED',
        error: 'EGG_PANEL_VERSION_REQUIRED',
      });
    },
  );
  it.each(['1.0.0-rc.10', '1.0.0-rc.11', '1.0.0', '1.1.0'])(
    'allows compatible release %s',
    (version) => {
      const row = entry();
      applyEggPanelRequirement(row, build(version));
      expect(row).toMatchObject({
        state: 'NEW',
        panelCompatibility: 'COMPATIBLE',
      });
    },
  );
  it('does not turn unsupported installers or conflicts into importable definitions', () => {
    for (const state of ['UNSUPPORTED', 'CONFLICT', 'INVALID'] as const) {
      const row = { ...entry(), state };
      applyEggPanelRequirement(row, build('1.0.0'));
      expect(row.state).toBe(state);
    }
  });
  it('keeps source checkout behavior explicit without claiming released compatibility', () => {
    const row = entry();
    applyEggPanelRequirement(row, build('development', 'development'));
    expect(row).toMatchObject({
      state: 'NEW',
      panelCompatibility: 'DEVELOPMENT',
    });
    const mislabeled = entry();
    applyEggPanelRequirement(mislabeled, build('development', 'stable'));
    expect(mislabeled.state).toBe('UNSUPPORTED');
  });
  it('keeps legacy community catalogs without requirements usable', () => {
    expect(readEggMinimumPanelVersion(undefined)).toBeUndefined();
    const row = entry();
    delete row.minPanelVersion;
    applyEggPanelRequirement(row, build('0.1.0'));
    expect(row.state).toBe('NEW');
    expect(row.panelCompatibility).toBeUndefined();
  });
  it.each([
    null,
    '',
    true,
    1,
    'v1.0.0',
    '1.0',
    '01.0.0',
    '1.0.0-rc.01',
    '1.0.0-preview.1',
    '1.0.0\n',
    '9999999999.0.0',
  ])('rejects malformed or noncanonical minimum %s', (value) => {
    expect(() => readEggMinimumPanelVersion(value)).toThrow(
      'Invalid minimum panel version',
    );
  });
});
