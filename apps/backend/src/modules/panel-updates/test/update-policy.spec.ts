import {
  DEFAULT_PANEL_UPDATE_SETTINGS,
  validateConfiguration,
} from '@shared/types';
import { comparePanelVersions, selectPanelRelease } from '../release-selection';

const policy = () => structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS);
const release = (tag: string, extra = {}) => ({
  tag_name: tag,
  published_at: '2026-12-13T10:00:00Z',
  draft: false,
  prerelease: tag.includes('-'),
  ...extra,
});
describe('Panel update channels and policy', () => {
  it('defaults to checking stable versions without downloading or installing', () => {
    expect(validateConfiguration('updates', policy())).toMatchObject({
      automaticChecks: true,
      channel: 'stable',
      automaticDownload: false,
      automaticInstall: false,
    });
  });
  it('validates automation preferences while runtime readiness is enforced by the repository', () => {
    expect(
      validateConfiguration('updates', {
        ...policy(),
        automaticDownload: true,
        automaticInstall: true,
      }).automaticInstall,
    ).toBe(true);
    expect(() =>
      validateConfiguration('updates', { ...policy(), automaticInstall: true }),
    ).toThrow('PANEL_UPDATE_DOWNLOAD_REQUIRED');
  });
  it.each([
    { channel: 'alpha' },
    { checkIntervalHours: 0 },
    { checkIntervalHours: 169 },
    { checkIntervalHours: '6' },
    { automaticChecks: 'true' },
    { windowStart: '25:00' },
    { windowEnd: '02:00' },
    { timeZone: 'No/Such_Zone' },
    { updateDays: [] },
    { updateDays: [0, 0] },
    { updateDays: [7] },
    { updateDays: ['1'] },
    { pinnedVersion: '../main' },
    { pinnedVersion: 'v1.0.0' },
    { pinnedVersion: '1.0.0-rc.1' },
    { ignoredVersions: ['1.0.0', '1.0.0'] },
    { automaticScope: 'major' },
    { pinnedVersion: '1.0.0', ignoredVersions: ['1.0.0'] },
    { ignoredVersions: ['1.0.0-beta.1'] },
  ])('rejects malformed or contradictory settings: %j', (extra) => {
    expect(() =>
      validateConfiguration('updates', { ...policy(), ...extra }),
    ).toThrow();
  });
  it('allows a cross-midnight policy and a testing pin without activating installation', () => {
    expect(
      validateConfiguration('updates', {
        ...policy(),
        channel: 'testing',
        pinnedVersion: '1.0.0-rc.1',
        windowStart: '23:00',
        windowEnd: '01:00',
        timeZone: 'Europe/Warsaw',
      }),
    ).toMatchObject({ pinnedVersion: '1.0.0-rc.1', automaticInstall: false });
  });
  it('keeps stable isolated and orders beta, RC and stable numerically', () => {
    const data = [
      release('v1.1.0-rc.2'),
      release('v1.1.0-beta.10'),
      release('v1.0.9'),
      release('v1.1.0-rc.10'),
      release('v1.2.0-alpha.1'),
      release('v9.0.0', { draft: true }),
    ];
    expect(selectPanelRelease(data, policy())?.version).toBe('1.0.9');
    expect(
      selectPanelRelease(data, { ...policy(), channel: 'testing' })?.version,
    ).toBe('1.1.0-rc.10');
    expect(comparePanelVersions('1.1.0', '1.1.0-rc.10')).toBe(1);
    expect(comparePanelVersions('1.1.0-rc.1', '1.1.0-beta.99')).toBe(1);
    expect(comparePanelVersions('1.1.0-beta.10', '1.1.0-beta.2')).toBe(1);
    expect(comparePanelVersions('1.1.0-rc.1', '1.1.0')).toBe(-1);
    expect(comparePanelVersions('development', '1.0.0')).toBeNull();
  });
  it('selects only the pinned version and never invents one outside the response', () => {
    const data = [release('v1.0.0'), release('v1.1.0')];
    expect(
      selectPanelRelease(data, { ...policy(), pinnedVersion: '1.0.0' })
        ?.version,
    ).toBe('1.0.0');
    expect(
      selectPanelRelease(data, { ...policy(), pinnedVersion: '0.9.0' }),
    ).toBeNull();
  });
  it('rebuilds trusted release links and ignores malformed or undated entries', () => {
    expect(
      selectPanelRelease(
        [
          release('v1.2.0', { published_at: null }),
          release('v1.1.0', { html_url: 'https://evil.invalid' }),
        ],
        policy(),
      )?.url,
    ).toBe('https://github.com/Tyravex/panel/releases/tag/v1.1.0');
  });
});
