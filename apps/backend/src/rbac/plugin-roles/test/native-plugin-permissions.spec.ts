import { filterEnabledNativePermissions } from '../native-plugin-permissions';

describe('dynamic native plugin permission suspension', () => {
  const findMany = jest.fn();
  beforeEach(() => findMany.mockReset());
  it('does not query the database for core permissions or unknown capabilities', async () => {
    const permissions = ['user:read', 'unknown-plugin:read'];
    expect(
      await filterEnabledNativePermissions(
        { plugin: { findMany } } as never,
        permissions,
      ),
    ).toEqual(['user:read']);
    expect(findMany).not.toHaveBeenCalled();
  });
  it('requires an active, compiled native registration and never mutates role assignments', async () => {
    findMany.mockResolvedValue([{ id: 'tyravex.user-last-seen' }]);
    const permissions = Object.freeze(['user:read', 'user-last-seen:read']);
    expect(
      await filterEnabledNativePermissions(
        { plugin: { findMany } } as never,
        permissions,
      ),
    ).toEqual([...permissions]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        type: 'INTEGRATION',
        status: 'INSTALLED',
        OR: [
          {
            id: 'tyravex.user-last-seen',
            storagePath: 'native/tyravex.user-last-seen',
            version: { in: ['0.2.1', '0.2.0', '0.1.1', '0.1.0'] },
          },
        ],
      },
      select: { id: true },
    });
  });
  it.each([
    'disabled',
    'uninstalled',
    'foreign storage',
    'foreign type',
    'unsupported version',
  ])(
    'suspends the capability for %s while preserving other permissions',
    async () => {
      findMany.mockResolvedValue([]);
      expect(
        await filterEnabledNativePermissions(
          { plugin: { findMany } } as never,
          ['user:read', 'user-last-seen:read', 'support:read'],
        ),
      ).toEqual(['user:read']);
    },
  );
  it('fails closed for only the optional plugin capability if its registration lookup fails', async () => {
    findMany.mockRejectedValue(new Error('database lookup unavailable'));
    expect(
      await filterEnabledNativePermissions({ plugin: { findMany } } as never, [
        'user:read',
        'user-last-seen:read',
        'support:read',
      ]),
    ).toEqual(['user:read']);
  });
});
