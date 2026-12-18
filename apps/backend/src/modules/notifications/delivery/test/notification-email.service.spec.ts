import type { Prisma } from '@prisma/client';
import { createDefaultNotificationPreferences } from '@shared/types';
import { NotificationEmailService } from '../notification-email.service';
import { NotificationPreferencesService } from '../../notification-preferences.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';

jest.mock('@/modules/services/access/service-access.service', () => ({
  resolveServiceAccess: jest.fn(),
}));

describe('Durable notification e-mail delivery', () => {
  const previousUrl = process.env.PANEL_PUBLIC_URL;
  const previousKey = process.env.PANEL_SECURITY_KEY;
  const row = {
    id: 31,
    userId: 7,
    occurrences: 2,
    content: '{"token":"must-not-leak"}',
    audience: 'PERSONAL',
    category: 'ACCOUNT',
    severity: 'info',
    eventKey: null,
    resourceType: null,
    resourceId: null,
  };
  const user = {
    id: 7,
    isActive: true,
    email: 'recipient@tyravex.invalid',
    emailVerifiedAt: new Date(),
    language: 'en',
    roles: [] as { role: { permissions: { name: string }[] } }[],
  };
  const db = {
    notification: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    plugin: { findMany: jest.fn(), findUnique: jest.fn() },
  };
  const prefs = { get: jest.fn(), resolveForService: jest.fn() };
  const tasks = { enqueueNotificationEmail: jest.fn() };
  const mail = {
    readiness: jest.fn(),
    sendText: jest.fn<Promise<void>, [string, string, string]>(),
  };
  const tx = {
    notification: { findUnique: jest.fn() },
    notificationPreference: { findMany: jest.fn() },
    panelSetting: { findUnique: jest.fn() },
  };
  const payload = { userId: 7, notificationId: 31, occurrences: 2 };
  const service = new NotificationEmailService(
    db as never,
    prefs as never,
    tasks as never,
    mail as never,
  );
  const enabled = () => ({
    ...createDefaultNotificationPreferences(),
    channels: {
      ...createDefaultNotificationPreferences().channels,
      email: true,
    },
  });
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.PANEL_PUBLIC_URL = 'https://panel.tyravex.invalid';
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 41).toString('base64');
    db.notification.findUnique.mockResolvedValue(row);
    db.user.findUnique.mockResolvedValue(user);
    db.plugin.findMany.mockResolvedValue([]);
    prefs.get.mockResolvedValue(enabled());
    prefs.resolveForService.mockResolvedValue({ resolved: enabled() });
    mail.readiness.mockResolvedValue({ ready: true, publicUrlReady: true });
    mail.sendText.mockResolvedValue(undefined);
    tx.notification.findUnique.mockResolvedValue(row);
    tx.notificationPreference.findMany.mockResolvedValue([
      { scopeKey: 'account', value: { channels: { email: true } } },
    ]);
    tx.panelSetting.findUnique.mockResolvedValue(null);
    tasks.enqueueNotificationEmail.mockResolvedValue({ id: 'queued' });
    jest.mocked(resolveServiceAccess).mockResolvedValue({} as never);
  });
  afterAll(() => {
    if (previousUrl === undefined) delete process.env.PANEL_PUBLIC_URL;
    else process.env.PANEL_PUBLIC_URL = previousUrl;
    if (previousKey === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = previousKey;
  });

  it('only queues from the event transaction and never calls SMTP or independent preference reads there', async () => {
    await service.enqueue({ id: 31, userId: 7, occurrences: 2 }, tx as never);
    expect(tasks.enqueueNotificationEmail).toHaveBeenCalledWith(tx, payload);
    expect(prefs.get).not.toHaveBeenCalled();
    expect(mail.readiness).not.toHaveBeenCalled();
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('does not recursively send an SMTP failure alert through the failed SMTP channel', async () => {
    tx.notification.findUnique.mockResolvedValue({
      ...row,
      eventKey: 'smtpFailed',
    });
    await service.enqueue({ id: 31, userId: 7 }, tx as never);
    expect(tasks.enqueueNotificationEmail).not.toHaveBeenCalled();
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('respects severity filters both when queueing and before dispatch', async () => {
    tx.notificationPreference.findMany.mockResolvedValue([
      {
        scopeKey: 'account',
        value: { channels: { email: true }, severities: { info: false } },
      },
    ]);
    await service.enqueue({ id: 31, userId: 7 }, tx as never);
    expect(tasks.enqueueNotificationEmail).not.toHaveBeenCalled();
    prefs.get.mockResolvedValue({
      ...enabled(),
      severities: { ...enabled().severities, info: false },
    });
    await expect(service.deliver(payload)).resolves.toEqual({
      delivered: false,
      skipped: 'muted',
    });
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('does not apply browser quiet hours to explicitly enabled e-mail', async () => {
    prefs.get.mockResolvedValue({
      ...enabled(),
      quietHours: {
        enabled: true,
        start: '00:00',
        end: '00:00',
        days: [1, 2, 3, 4, 5, 6, 7],
        timeZone: 'UTC',
      },
    });
    await expect(service.deliver(payload)).resolves.toEqual({
      delivered: true,
    });
    expect(mail.sendText).toHaveBeenCalledTimes(1);
  });
  it('resolves service overrides and legacy success preferences on the same connection', async () => {
    tx.notification.findUnique.mockResolvedValue({
      ...row,
      resourceType: 'SERVICE',
      resourceId: 'svc-a',
      severity: 'success',
    });
    tx.notificationPreference.findMany.mockResolvedValue([
      { scopeKey: 'account', value: { channels: { email: true } } },
      {
        scopeKey: 'service:svc-a',
        inherit: false,
        value: { showSuccess: false },
      },
    ]);
    await service.enqueue({ id: 31, userId: 7 }, tx as never);
    expect(tasks.enqueueNotificationEmail).not.toHaveBeenCalled();
  });
  it('does not break history generation when mail encryption is unconfigured or the user opted out', async () => {
    delete process.env.PANEL_SECURITY_KEY;
    await expect(
      service.enqueue({ id: 31, userId: 7 }, tx as never),
    ).resolves.toBeUndefined();
    expect(tasks.enqueueNotificationEmail).not.toHaveBeenCalled();
    tx.notificationPreference.findMany.mockResolvedValue([]);
    await service.enqueue({ id: 31, userId: 7 }, tx as never);
    expect(tasks.enqueueNotificationEmail).not.toHaveBeenCalled();
  });
  it('encrypts the outbox payload and uses an immutable event-occurrence deduplication key', async () => {
    const upsert = jest
      .fn<
        Promise<{ id: string; status: string }>,
        [Prisma.SystemTaskUpsertArgs]
      >()
      .mockResolvedValue({ id: 'queued', status: 'PENDING' });
    await new SystemTaskRepository(db as never).enqueueNotificationEmail(
      { systemTask: { upsert } } as unknown as Prisma.TransactionClient,
      payload,
    );
    const call = upsert.mock.calls[0][0] as {
      where: { dedupeKey: string };
      create: {
        id: string;
        kind: string;
        encryptedPayload: string;
        payload?: unknown;
      };
      update: object;
    };
    expect(call.where.dedupeKey).toBe('notification-email:31:2');
    expect(call.update).toEqual({});
    expect(call.create.kind).toBe('NOTIFICATION_EMAIL');
    expect(call.create.payload).toBeUndefined();
    expect(
      JSON.parse(
        decryptSecuritySecret(
          call.create.encryptedPayload,
          `system-task:${call.create.id}`,
        ),
      ),
    ).toEqual(payload);
  });
  it.each([
    ['en', 'A new event'],
    ['pl', 'Nowe zdarzenie'],
    ['de', 'Ein neues Ereignis'],
  ])(
    'sends a neutral localized %s notification without raw event contents',
    async (language, snippet) => {
      db.user.findUnique.mockResolvedValue({ ...user, language });
      await expect(service.deliver(payload)).resolves.toEqual({
        delivered: true,
      });
      expect(mail.sendText).toHaveBeenCalledWith(
        user.email,
        expect.any(String),
        expect.stringContaining(snippet),
      );
      const body = mail.sendText.mock.calls[0][2];
      expect(body).toContain('https://panel.tyravex.invalid/notifications');
      expect(body).not.toContain('must-not-leak');
      expect(body).not.toContain('token');
    },
  );
  it.each([{ isActive: false }, { emailVerifiedAt: null }])(
    'skips an unavailable or unverified recipient: %p',
    async (change) => {
      db.user.findUnique.mockResolvedValue({ ...user, ...change });
      expect(await service.deliver(payload)).toEqual({
        delivered: false,
        skipped: 'recipientUnavailable',
      });
      expect(mail.sendText).not.toHaveBeenCalled();
    },
  );
  it('does not deliver administrative events after the required permission is revoked', async () => {
    db.notification.findUnique.mockResolvedValue({
      ...row,
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      resourceType: 'NODE',
      eventKey: 'nodeOffline',
    });
    expect(await service.deliver(payload)).toEqual({
      delivered: false,
      skipped: 'accessRevoked',
    });
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('uses current administrative permissions rather than queue-time authorization', async () => {
    db.notification.findUnique.mockResolvedValue({
      ...row,
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      resourceType: 'NODE',
      eventKey: 'nodeOffline',
    });
    db.user.findUnique.mockResolvedValue({
      ...user,
      roles: [{ role: { permissions: [{ name: 'node:read' }] } }],
    });
    expect(await service.deliver(payload)).toEqual({ delivered: true });
  });
  it('checks personal service access again before delivering an old queued message', async () => {
    db.notification.findUnique.mockResolvedValue({
      ...row,
      category: 'SERVICE',
      resourceType: 'SERVICE',
      resourceId: 'svc-a',
    });
    jest.mocked(resolveServiceAccess).mockRejectedValue(new Error('Forbidden'));
    expect(await service.deliver(payload)).toEqual({
      delivered: false,
      skipped: 'accessRevoked',
    });
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it.each(['channel', 'category', 'success'])(
    'honors current %s delivery preferences at execution time',
    async (mode) => {
      const value = enabled();
      if (mode === 'channel') value.channels.email = false;
      if (mode === 'category') value.categories.ACCOUNT = false;
      if (mode === 'success') {
        value.showSuccess = false;
        db.notification.findUnique.mockResolvedValue({
          ...row,
          severity: 'success',
        });
      }
      prefs.get.mockResolvedValue(value);
      expect(await service.deliver(payload)).toEqual({
        delivered: false,
        skipped: 'muted',
      });
      expect(mail.sendText).not.toHaveBeenCalled();
    },
  );
  it.each([
    { ready: false, publicUrlReady: true },
    { ready: true, publicUrlReady: false },
  ])('requires current SMTP and public URL readiness: %p', async (ready) => {
    mail.readiness.mockResolvedValue(ready);
    expect(await service.deliver(payload)).toEqual({
      delivered: false,
      skipped: 'mailUnavailable',
    });
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('skips superseded occurrences both when claimed and immediately before dispatch', async () => {
    db.notification.findUnique.mockResolvedValueOnce({
      ...row,
      occurrences: 3,
    });
    expect(await service.deliver(payload)).toEqual({
      delivered: false,
      skipped: 'superseded',
    });
    db.notification.findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce({ userId: 7, occurrences: 3 });
    expect(await service.deliver(payload)).toEqual({
      delivered: false,
      skipped: 'superseded',
    });
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('honors worker cancellation and propagates sanitized SMTP failure handling to the durable worker', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(service.deliver(payload, controller.signal)).rejects.toThrow(
      'SYSTEM_TASK_INTERRUPTED',
    );
    expect(mail.sendText).not.toHaveBeenCalled();
    mail.sendText.mockRejectedValue(new Error('SMTP_DELIVERY_FAILED'));
    await expect(service.deliver(payload)).rejects.toThrow(
      'SMTP_DELIVERY_FAILED',
    );
  });
  it('rejects injected recipient addresses and malformed identities in encrypted work payloads', async () => {
    await expect(
      service.deliver({ ...payload, email: 'attacker@tyravex.invalid' }),
    ).rejects.toThrow('INVALID_NOTIFICATION_EMAIL_TASK');
    await expect(
      service.deliver({ ...payload, occurrences: 0 }),
    ).rejects.toThrow('INVALID_NOTIFICATION_EMAIL_TASK');
    expect(mail.sendText).not.toHaveBeenCalled();
  });
  it('reports e-mail capability only for verified active accounts with usable SMTP and a public URL', async () => {
    db.plugin.findUnique.mockResolvedValue(null);
    const preferences = new NotificationPreferencesService(
      db as never,
      undefined,
      mail as never,
    );
    expect(await preferences.capabilities(7)).toEqual({
      emailReady: true,
      discordReady: false,
    });
    db.user.findUnique.mockResolvedValue({ ...user, emailVerifiedAt: null });
    expect((await preferences.capabilities(7)).emailReady).toBe(false);
    db.user.findUnique.mockResolvedValue(user);
    delete process.env.PANEL_SECURITY_KEY;
    expect((await preferences.capabilities(7)).emailReady).toBe(false);
  });
});
