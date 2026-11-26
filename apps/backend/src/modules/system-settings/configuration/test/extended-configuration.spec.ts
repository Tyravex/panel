import {
  DEFAULT_CONFIGURATION,
  upgradeConfiguration,
  validateConfiguration,
} from '@shared/types';

describe('Extended system configuration', () => {
  it('upgrades persisted legacy settings without changing their existing values', () => {
    expect(
      upgradeConfiguration('backups', {
        enabled: true,
        hourUtc: 8,
        retentionCount: 23,
        includeAssets: false,
      }),
    ).toEqual({
      enabled: true,
      hourUtc: 8,
      retentionCount: 23,
      includeAssets: false,
      manualRetentionCount: 5,
      storageLimitMb: null,
    });
    const legacy = Object.fromEntries(
      Object.entries(DEFAULT_CONFIGURATION.security).filter(
        ([key]) =>
          ![
            'maxConcurrentSessions',
            'absoluteLifetimeHours',
            'requireVerifiedEmailForInstall',
          ].includes(key),
      ),
    );
    expect(upgradeConfiguration('security', legacy)).toEqual(
      DEFAULT_CONFIGURATION.security,
    );
  });
  it('keeps API writes strict and allows increased independent backup limits', () => {
    expect(() =>
      validateConfiguration('backups', { enabled: false }),
    ).toThrow();
    expect(
      validateConfiguration('backups', {
        ...DEFAULT_CONFIGURATION.backups,
        manualRetentionCount: 100,
        retentionCount: 200,
      }).manualRetentionCount,
    ).toBe(100);
    expect(() =>
      upgradeConfiguration('backups', { unexpected: true }),
    ).toThrow();
  });
  it.each([0, 1001, 1.5])(
    'rejects invalid manual retention %s',
    (manualRetentionCount) =>
      expect(() =>
        validateConfiguration('backups', {
          ...DEFAULT_CONFIGURATION.backups,
          manualRetentionCount,
        }),
      ).toThrow(),
  );
  it.each([1, 6, 3651])(
    'rejects unsafe operation history window %s',
    (historyRetentionDays) =>
      expect(() =>
        validateConfiguration('operations', { historyRetentionDays }),
      ).toThrow(),
  );
  it('does not enable history cleanup or an email policy by default', () => {
    expect(DEFAULT_CONFIGURATION.operations.historyRetentionDays).toBe(0);
    expect(DEFAULT_CONFIGURATION.security.requireVerifiedEmailForInstall).toBe(
      false,
    );
    expect(DEFAULT_CONFIGURATION.security.maxConcurrentSessions).toBeNull();
  });
  it('validates presets as constrained unique records', () => {
    const preset = {
      id: 'bot-small',
      name: 'Small bot',
      memoryMb: 512,
      cpuPercent: 10,
      diskMb: 1024,
    };
    expect(
      validateConfiguration('resources', { presets: [preset] }).presets,
    ).toEqual([preset]);
    for (const presets of [
      [preset, preset],
      [{ ...preset, cpuPercent: 101 }],
      [{ ...preset, name: '' }],
      [{ ...preset, extra: true }],
    ])
      expect(() => validateConfiguration('resources', { presets })).toThrow();
  });
});
