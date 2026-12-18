import {
  activeMaintenance,
  DEFAULT_CONFIGURATION,
  effectiveIdleMinutes,
  validateConfiguration,
} from '@shared/types';
describe('Versioned configuration contracts', () => {
  it('keeps new integrations disabled and rejects unknown or secret fields', () => {
    expect(DEFAULT_CONFIGURATION.security.mfaEnabled).toBe(false);
    expect(DEFAULT_CONFIGURATION.mail.enabled).toBe(false);
    expect(DEFAULT_CONFIGURATION.backups.enabled).toBe(false);
    expect(() =>
      validateConfiguration('mail', {
        ...DEFAULT_CONFIGURATION.mail,
        password: 'secret',
      }),
    ).toThrow();
    expect(() =>
      validateConfiguration('security', {
        ...DEFAULT_CONFIGURATION.security,
        loginIpLimit: 0,
      }),
    ).toThrow();
  });
  it('requires an automatic end for blocking maintenance and applies an exclusive end', () => {
    expect(() =>
      validateConfiguration('maintenance', {
        ...DEFAULT_CONFIGURATION.maintenance,
        mode: 'restricted',
      }),
    ).toThrow('MAINTENANCE_END_REQUIRED');
    const value = {
      ...DEFAULT_CONFIGURATION.maintenance,
      mode: 'read-only' as const,
      startsAt: '2026-11-26T12:00:00Z',
      endsAt: '2026-11-26T13:00:00Z',
    };
    expect(activeMaintenance(value, Date.parse(value.startsAt))).toBe(true);
    expect(activeMaintenance(value, Date.parse(value.endsAt))).toBe(false);
  });
  it('only tightens user inactivity preferences with a global limit', () => {
    expect(effectiveIdleMinutes(15, 30)).toBe(15);
    expect(effectiveIdleMinutes(60, 30)).toBe(30);
    expect(effectiveIdleMinutes(null, 30)).toBe(30);
    expect(effectiveIdleMinutes(null, null)).toBeNull();
  });
  it('does not allow requiring a disabled MFA feature', () => {
    expect(() =>
      validateConfiguration('security', {
        ...DEFAULT_CONFIGURATION.security,
        requireAdminMfa: true,
      }),
    ).toThrow('MFA_ENABLE_REQUIRED');
  });
});
describe('Administrative alert audience and reminder settings', () => {
  it('upgrades old alert documents with safe additive defaults', () => {
    const old = { ...DEFAULT_CONFIGURATION.alerts };
    delete old.recipientPermissions;
    delete old.repeatIntervalMinutes;
    delete old.notifyRecovery;
    expect(validateConfiguration('alerts', old)).toMatchObject({
      recipientPermissions: ['system:read'],
      repeatIntervalMinutes: 60,
      notifyRecovery: true,
    });
  });
  it('rejects invalid recipient permissions, duplicate audiences and unsafe reminder intervals', () => {
    for (const recipientPermissions of [
      [],
      ['role:manage'],
      ['system:read', 'system:read'],
      ['system:read', 'node:read', 'backup:read', 'mail:read', 'user:read'],
    ]) {
      expect(() =>
        validateConfiguration('alerts', {
          ...DEFAULT_CONFIGURATION.alerts,
          recipientPermissions,
        }),
      ).toThrow('INVALID_CONFIGURATION');
    }
    for (const repeatIntervalMinutes of [0, 4, 1441, 10.5, '60'])
      expect(() =>
        validateConfiguration('alerts', {
          ...DEFAULT_CONFIGURATION.alerts,
          repeatIntervalMinutes,
        }),
      ).toThrow('INVALID_CONFIGURATION');
    expect(
      validateConfiguration('alerts', {
        ...DEFAULT_CONFIGURATION.alerts,
        recipientPermissions: ['node:read', 'mail:read'],
        repeatIntervalMinutes: 5,
      }),
    ).toMatchObject({ repeatIntervalMinutes: 5 });
  });
});
