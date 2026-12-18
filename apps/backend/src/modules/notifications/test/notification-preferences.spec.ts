import {
  NotificationPreferencesService,
  notificationPreferenceInput,
} from '../notification-preferences.service';
describe('Notification experience input boundaries', () => {
  it.each([
    { sound: { volume: 101 } },
    { sound: { tone: 'url' } },
    { quietHours: { days: [1, 1] } },
    { quietHours: { timeZone: 'No/Such_Zone' } },
    { quietHours: { start: '24:00' } },
    { severities: { error: 'true' } },
    { hideContent: 1 },
    { sound: { volume: 50, url: 'https://example.invalid' } },
  ])('rejects invalid presentation preferences: %j', (value) => {
    expect(() => notificationPreferenceInput(value)).toThrow(
      'INVALID_NOTIFICATION_PREFERENCES',
    );
  });
  it('accepts a bounded personal patch without adding provider consent', () => {
    expect(
      notificationPreferenceInput({
        sound: { tone: 'pulse', volume: 80 },
        hideContent: true,
        quietHours: { enabled: true, days: [1, 2], timeZone: 'UTC' },
      }),
    ).toEqual({
      sound: { tone: 'pulse', volume: 80 },
      hideContent: true,
      quietHours: { enabled: true, days: [1, 2], timeZone: 'UTC' },
    });
  });
});
describe('account notification preferences', () => {
  const tx = {
    panelSetting: { upsert: jest.fn() },
    notificationPreference: {
      findUnique: jest.fn(),
      upsert: jest.fn<Promise<unknown>, [Record<string, unknown>]>(),
    },
    $queryRaw: jest.fn(),
  };
  const db = {
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    systemConfiguration: { findUnique: jest.fn().mockResolvedValue(null) },
    panelSetting: { findUnique: jest.fn(), upsert: tx.panelSetting.upsert },
    notificationPreference: { findUnique: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn((callback: (value: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const preferences = new NotificationPreferencesService(db as never);
  beforeEach(() => {
    jest.resetAllMocks();
    db.$transaction.mockImplementation((callback) => callback(tx));
    db.notificationPreference.findUnique.mockResolvedValue(null);
    tx.notificationPreference.findUnique.mockResolvedValue(null);
    db.panelSetting.findUnique.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue(null);
    db.systemConfiguration.findUnique.mockResolvedValue(null);
  });
  it('defaults to showing successes without creating a record', async () => {
    db.panelSetting.findUnique.mockResolvedValue(null);
    await expect(preferences.get(7)).resolves.toMatchObject({
      showSuccess: true,
      version: 0,
      channels: {
        panel: true,
        toast: true,
        email: false,
        discord: false,
        sound: false,
      },
    });
    expect(db.panelSetting.upsert).not.toHaveBeenCalled();
  });
  it('saves false for the authenticated owner using a fixed namespaced key', async () => {
    tx.panelSetting.upsert.mockImplementation(() => {
      db.panelSetting.findUnique.mockResolvedValue({ booleanValue: false });
      return Promise.resolve({});
    });
    await expect(preferences.save(7, false)).resolves.toMatchObject({
      showSuccess: false,
    });
    expect(db.panelSetting.upsert).toHaveBeenCalledWith({
      where: { key: 'user:7:notifications:success' },
      create: { key: 'user:7:notifications:success', booleanValue: false },
      update: { booleanValue: false },
    });
    db.panelSetting.findUnique.mockResolvedValue({ booleanValue: false });
    await expect(preferences.get(8)).resolves.toMatchObject({
      showSuccess: false,
    });
    expect(db.panelSetting.findUnique).toHaveBeenCalledWith({
      where: { key: 'user:8:notifications:success' },
    });
  });
  it('rejects a stale version without persisting and merges only explicit category/channel changes', async () => {
    tx.notificationPreference.findUnique.mockResolvedValue({
      version: 2,
      value: { channels: { toast: false }, categories: { BACKUP: false } },
    });
    await expect(
      preferences.save(7, { expectedVersion: 1, channels: { sound: true } }),
    ).rejects.toThrow('NOTIFICATION_PREFERENCES_CHANGED');
    expect(tx.notificationPreference.upsert).not.toHaveBeenCalled();
    await preferences.save(7, {
      expectedVersion: 2,
      channels: { sound: true },
    });
    const written = tx.notificationPreference.upsert.mock.calls[0][0] as {
      update: { value: unknown };
    };
    expect(written.update.value).toEqual({
      channels: { toast: false, sound: true },
      categories: { BACKUP: false },
    });
  });
  it('loads one account and one preferences page for 200 service scopes', async () => {
    db.notificationPreference.findMany.mockResolvedValue([
      {
        serviceId: 'service-1',
        inherit: false,
        value: { channels: { toast: false } },
      },
    ]);
    const result = await preferences.resolveMany(
      7,
      Array.from({ length: 200 }, (_, i) => `service-${i}`),
    );
    expect(result.get('service-1')?.channels.toast).toBe(false);
    expect(result.get('service-2')?.channels.toast).toBe(true);
    expect(db.panelSetting.findUnique).toHaveBeenCalledTimes(1);
    expect(db.notificationPreference.findUnique).toHaveBeenCalledTimes(1);
    expect(db.notificationPreference.findMany).toHaveBeenCalledTimes(1);
  });
});
