import { MINECRAFT_TOOL_READS } from '@shared/types';
import {
  assertWorkspaceServicePermission,
  workspacePermissions,
} from '../workspace-access.policy';
import { MINECRAFT_READ_PERMISSIONS } from '../minecraft-workspace.policy';

describe('Minecraft module workspace permissions', () => {
  const member = (permissions: string[]) => ({
    service: { findUnique: jest.fn().mockResolvedValue({ userId: 1 }) },
    serviceMember: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ permissions, user: { isActive: true } }),
    },
  });
  it.each(MINECRAFT_TOOL_READS)(
    'requires the explicit read grant for %s on every check',
    async (operation) => {
      const grant = MINECRAFT_READ_PERMISSIONS[operation];
      expect(grant).toBeDefined();
      expect(workspacePermissions(operation)).toEqual(['service:view', grant]);
      await expect(
        assertWorkspaceServicePermission(
          member(['service:view']) as never,
          2,
          's',
          operation,
        ),
      ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
      await expect(
        assertWorkspaceServicePermission(
          member(['service:view', grant]) as never,
          2,
          's',
          operation,
        ),
      ).resolves.toMatchObject({ isOwner: false });
      await expect(
        assertWorkspaceServicePermission(
          member(['service:view', grant]) as never,
          2,
          's',
          operation,
          {},
          true,
        ),
      ).resolves.toMatchObject({ isOwner: false });
    },
  );
  it.each([
    [
      'minecraft.config.save',
      {},
      ['service:minecraft:configuration:view', 'service:minecraft:manage'],
    ],
    [
      'minecraft.controls.save',
      {},
      [
        'service:minecraft:diagnostics:view',
        'service:minecraft:configuration:view',
        'service:minecraft:manage',
      ],
    ],
    [
      'minecraft.icon.save',
      {},
      ['service:appearance:view', 'service:appearance:manage'],
    ],
    [
      'minecraft.world.delete',
      {},
      ['service:minecraft:worlds:view', 'service:minecraft:worlds:delete'],
    ],
    [
      'minecraft.world.export',
      {},
      [
        'service:minecraft:worlds:view',
        'service:files:read',
        'service:files:secrets',
      ],
    ],
    [
      'minecraft.player.action',
      { tool: { action: 'pardon' } },
      ['service:minecraft:players:view', 'service:minecraft:moderate'],
    ],
    [
      'minecraft.player.action',
      { tool: { action: 'teleport' } },
      ['service:minecraft:players:view', 'service:minecraft:teleport'],
    ],
    [
      'minecraft.player.action',
      { tool: { action: 'give' } },
      ['service:minecraft:players:view', 'service:minecraft:give'],
    ],
    [
      'minecraft.player.action',
      { tool: { action: 'heal' } },
      ['service:minecraft:players:view', 'service:minecraft:gameplay'],
    ],
    [
      'minecraft.player.action',
      { tool: { action: 'op' } },
      ['service:minecraft:players:view', 'service:minecraft:op'],
    ],
    [
      'minecraft.extensions.apply',
      {},
      ['service:minecraft:extensions:view', 'service:minecraft:extensions'],
    ],
  ] as const)(
    'keeps module prerequisites for %s',
    (operation, args, expected) => {
      expect(workspacePermissions(operation, args)).toEqual(
        expect.arrayContaining(expected),
      );
    },
  );
  it('keeps runtime preflight and network outside basic service viewing', () => {
    expect(workspacePermissions('runtime.network')).toEqual([
      'service:view',
      'service:network:view',
    ]);
    expect(workspacePermissions('runtime.preflight')).toEqual([
      'service:view',
      'service:settings:view',
    ]);
  });
});
