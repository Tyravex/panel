import { NotificationPreferencesService } from '../notification-preferences.service';
describe('account notification preferences', () => {
  const db = { panelSetting: { findUnique: jest.fn(), upsert: jest.fn() } };
  const preferences = new NotificationPreferencesService(db as never);
  beforeEach(() => jest.clearAllMocks());
  it('defaults to showing successes without creating a record', async () => {
    db.panelSetting.findUnique.mockResolvedValue(null);
    await expect(preferences.get(7)).resolves.toEqual({ showSuccess: true });
    expect(db.panelSetting.upsert).not.toHaveBeenCalled();
  });
  it('saves false for the authenticated owner using a fixed namespaced key', async () => {
    await expect(preferences.save(7, false)).resolves.toEqual({ showSuccess: false });
    expect(db.panelSetting.upsert).toHaveBeenCalledWith({ where: { key: 'user:7:notifications:success' }, create: { key: 'user:7:notifications:success', booleanValue: false }, update: { booleanValue: false } });
    db.panelSetting.findUnique.mockResolvedValue({ booleanValue: false });
    await expect(preferences.get(8)).resolves.toEqual({ showSuccess: false });
    expect(db.panelSetting.findUnique).toHaveBeenCalledWith({ where: { key: 'user:8:notifications:success' } });
  });
});
