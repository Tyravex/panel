const test = require('node:test');
const assert = require('node:assert/strict');
const {
  inferNotificationMetadata,
  normalizeNotificationMetadata,
  canReadNotificationMetadata,
  normalizeNotificationPreferences,
  createDefaultNotificationPreferences,
} = require('../dist/index.js');

test('notification audience follows its producer, while resource permissions constrain administrative access', () => {
  const personal = inferNotificationMetadata('tyravex:runtime:v1:' + JSON.stringify({ serviceId: 'svc-1', kind: 'CRASHED' }));
  assert.equal(personal.audience, 'PERSONAL');
  assert.equal(personal.severity, 'error');
  const node = inferNotificationMetadata('tyravex:system:v1:' + JSON.stringify({ event: 'nodeOffline', resourceId: 'node-1' }));
  assert.equal(node.audience, 'ADMIN');
  assert.equal(canReadNotificationMetadata(node, ['system:read']), false);
  assert.equal(canReadNotificationMetadata(node, ['node:read']), true);
  const mail = { ...node, eventKey: 'smtpFailed', resourceType: 'MAIL' };
  assert.equal(canReadNotificationMetadata(mail, ['node:read']), false);
  assert.equal(canReadNotificationMetadata(mail, ['mail:read']), true);
});

test('old success preferences survive normalization and defaults do not share mutable state', () => {
  const first = normalizeNotificationPreferences(null, false);
  first.categories.SECURITY = false;
  first.channels.toast = false;
  const second = normalizeNotificationPreferences(null, false);
  assert.equal(second.showSuccess, false);
  assert.equal(second.categories.SECURITY, true);
  assert.equal(second.channels.toast, true);
  assert.equal(second.channels.email, false);
  assert.equal(second.channels.sound, false);
  assert.deepEqual(normalizeNotificationPreferences({ channels: { toast: 'false' }, showSuccess: 'false' }), createDefaultNotificationPreferences());
});

test('plugin-owned structured metadata survives without encoding plugin semantics in the host', () => {
  const metadata = normalizeNotificationMetadata({ content: 'Plugin event', audience: 'PERSONAL', category: 'PLUGIN', severity: 'warning', resourceType: 'SUPPORT_TICKET', resourceId: 'ticket-1', eventKey: 'ACCESS_REVOKED' });
  assert.equal(metadata.resourceType, 'SUPPORT_TICKET');
  assert.equal(metadata.eventKey, 'ACCESS_REVOKED');
  assert.equal(metadata.severity, 'warning');
});

test('legacy schedules remain personal and carry their service identity and successful outcome', () => {
  const metadata = inferNotificationMetadata('Service schedule BACKUP: COMPLETED (svc-1).');
  assert.equal(metadata.audience, 'PERSONAL');
  assert.equal(metadata.category, 'BACKUP');
  assert.equal(metadata.resourceId, 'svc-1');
  assert.equal(metadata.severity, 'success');
});
