import { ServiceAppearanceService } from '../service-appearance.service';
const valid = {
  navigation: 'side',
  showResources: true,
  compact: false,
  advanced: false,
  autoScroll: true,
  wrapLines: false,
  timestamps: true,
  fontSize: 14,
};
describe('Account service appearance', () => {
  const db = { user: { findUnique: jest.fn(), update: jest.fn() } };
  const service = new ServiceAppearanceService(
    db as unknown as ConstructorParameters<typeof ServiceAppearanceService>[0],
  );
  beforeEach(() => jest.resetAllMocks());
  it('writes only the authenticated account and validated preferences', async () => {
    await service.save(7, valid);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { serviceAppearance: valid },
      select: { id: true },
    });
  });
  it.each([
    { ...valid, fontSize: 999 },
    { ...valid, userId: 8 },
    { ...valid, advanced: 'yes' },
    { navigation: 'top' },
  ])('rejects unsupported or partial data', async (value) => {
    await expect(service.save(7, value)).rejects.toThrow();
    expect(db.user.update).not.toHaveBeenCalled();
  });
  it('returns a fresh account without replacing its legacy browser defaults', async () => {
    db.user.findUnique.mockResolvedValue({ serviceAppearance: null });
    expect(await service.get(7)).toEqual({ preferences: null });
  });
});
