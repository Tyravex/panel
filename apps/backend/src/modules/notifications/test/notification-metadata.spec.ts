import {
  canReadNotificationMetadata,
  inferNotificationMetadata,
  normalizeNotificationMetadata,
  normalizeNotificationPreferences,
} from '@shared/types';
describe('Framework-free notification metadata and preferences', () => {
  it('classifies known legacy event families without looking at the recipient role', () => {
    expect(
      inferNotificationMetadata(
        'tyravex:system:v1:' +
          JSON.stringify({
            event: 'smtpFailed',
            resourceId: 'mail',
            resourceName: 'SMTP',
          }),
      ),
    ).toMatchObject({
      audience: 'ADMIN',
      resourceType: 'MAIL',
      severity: 'error',
    });
    expect(
      inferNotificationMetadata(
        'Service schedule BACKUP: COMPLETED (service-1).',
      ),
    ).toMatchObject({
      audience: 'PERSONAL',
      category: 'BACKUP',
      severity: 'success',
      resourceId: 'service-1',
    });
    expect(
      inferNotificationMetadata(
        'Installation requested for service service-1. Waiting for execution.',
      ),
    ).toMatchObject({
      category: 'SERVICE',
      resourceType: 'SERVICE',
      resourceId: 'service-1',
    });
  });
  it.each([
    'tyravex:system:v1:{broken',
    'tyravex:system:v1:[]',
    'plain message',
  ])('handles malformed or plain text safely: %s', (content) => {
    expect(inferNotificationMetadata(content)).toMatchObject({
      audience: 'PERSONAL',
      category: 'GENERAL',
      severity: 'info',
    });
  });
  it('never downgrades known administrative content because an additive database default is PERSONAL', () => {
    const metadata = normalizeNotificationMetadata({
      content:
        'tyravex:system:v1:' +
        JSON.stringify({ event: 'nodeOffline', resourceId: 'node-1' }),
      audience: 'PERSONAL',
      category: 'GENERAL',
      severity: 'info',
    });
    expect(metadata).toMatchObject({
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      severity: 'error',
    });
    expect(canReadNotificationMetadata(metadata, ['system:read'])).toBe(false);
    expect(canReadNotificationMetadata(metadata, ['node:read'])).toBe(true);
  });
  it('keeps plugin-owned explicit severity and rejects unsafe resource identifiers', () => {
    expect(
      inferNotificationMetadata(
        'tyravex:support:v1:' +
          JSON.stringify({
            event: 'RESOLVED',
            severity: 'success',
            serviceId: 'javascript:alert(1)',
          }),
      ),
    ).toMatchObject({
      category: 'PLUGIN',
      severity: 'success',
      resourceId: null,
    });
  });
  it('normalizes legacy preferences and allocates independent defaults', () => {
    const first = normalizeNotificationPreferences({ showSuccess: false });
    expect(first).toMatchObject({
      showSuccess: false,
      categories: { SECURITY: true },
      channels: { panel: true, email: false },
    });
    first.categories.SECURITY = false;
    expect(normalizeNotificationPreferences(null).categories.SECURITY).toBe(
      true,
    );
  });
});
