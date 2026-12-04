import {
  administrativeWorkspacePermissions,
  assertDeferredServiceActor,
} from '../deferred-actor.policy';
describe('Deferred service actor authority', () => {
  it('checks activity and every current global grant through role permissions', async () => {
    const db = { user: { findFirst: jest.fn().mockResolvedValue(null) } };
    await expect(
      assertDeferredServiceActor(db as never, 7, [
        'service:read:any',
        'service:minecraft:op:any',
      ]),
    ).rejects.toThrow('ACTOR_ACCESS_REVOKED');
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 7,
        isActive: true,
        AND: [
          {
            roles: {
              some: {
                role: { permissions: { some: { name: 'service:read:any' } } },
              },
            },
          },
          {
            roles: {
              some: {
                role: {
                  permissions: { some: { name: 'service:minecraft:op:any' } },
                },
              },
            },
          },
        ],
      },
      select: { id: true },
    });
  });
  it('does not require a global role from an active owner or member', async () => {
    const db = { user: { findFirst: jest.fn().mockResolvedValue({ id: 7 }) } };
    await expect(
      assertDeferredServiceActor(db as never, 7),
    ).resolves.toBeUndefined();
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: { id: 7, isActive: true },
      select: { id: true },
    });
  });
  it('preserves the admin route distinction between reads, changes and destructive resets', () => {
    expect(
      administrativeWorkspacePermissions('files.read', { path: '/bot.js' }),
    ).toEqual(['service:manage:any']);
    expect(administrativeWorkspacePermissions('software.detect')).toEqual([
      'service:read:any',
    ]);
    expect(
      administrativeWorkspacePermissions('software.detect', { force: true }),
    ).toEqual(['service:software:manage:any']);
    expect(
      administrativeWorkspacePermissions('software.apply', {
        plan: { input: { action: 'RESET' } },
      }),
    ).toEqual(['service:software:manage:any', 'service:software:reset:any']);
    expect(
      administrativeWorkspacePermissions('minecraft.properties.read'),
    ).toEqual(['service:read:any']);
    expect(
      administrativeWorkspacePermissions('minecraft.player.action', {
        tool: { action: 'op' },
      }),
    ).toEqual(['service:read:any', 'service:minecraft:op:any']);
    expect(
      administrativeWorkspacePermissions('minecraft.extensions.apply'),
    ).toEqual(['service:read:any', 'service:minecraft:extensions:any']);
  });
});
