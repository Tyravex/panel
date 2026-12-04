export const MINECRAFT_READ_PERMISSIONS: Readonly<Record<string, string>> = {
  'minecraft.status.read': 'service:minecraft:players:view',
  'minecraft.players.read': 'service:minecraft:players:view',
  'minecraft.worlds.read': 'service:minecraft:worlds:view',
  'minecraft.config.read': 'service:minecraft:configuration:view',
  'minecraft.icon.read': 'service:appearance:view',
  'minecraft.diagnostics.read': 'service:minecraft:diagnostics:view',
  'minecraft.extensions.read': 'service:minecraft:extensions:view',
};

/** Module reads remain explicit even when the actor can perform an action. */
export function minecraftWorkspacePermissions(
  operation: string,
  args: Record<string, unknown> = {},
): string[] {
  const read = MINECRAFT_READ_PERMISSIONS[operation];
  if (read) return [read];
  if (operation === 'minecraft.icon.save')
    return ['service:appearance:view', 'service:appearance:manage'];
  if (operation === 'minecraft.extensions.apply')
    return [
      'service:minecraft:extensions:view',
      'service:minecraft:extensions',
    ];
  if (operation === 'minecraft.player.action') {
    const action = String(
      (args.tool as { action?: string } | undefined)?.action ?? '',
    );
    const grant = ['op', 'deop'].includes(action)
      ? 'service:minecraft:op'
      : ['tp', 'teleport'].includes(action)
        ? 'service:minecraft:teleport'
        : ['gamemode', 'heal', 'feed'].includes(action)
          ? 'service:minecraft:gameplay'
          : action === 'give'
            ? 'service:minecraft:give'
            : 'service:minecraft:moderate';
    return ['service:minecraft:players:view', grant];
  }
  if (operation.startsWith('minecraft.world.'))
    return [
      'service:minecraft:worlds:view',
      operation === 'minecraft.world.delete'
        ? 'service:minecraft:worlds:delete'
        : 'service:minecraft:manage',
      ...(operation === 'minecraft.world.export'
        ? ['service:files:read', 'service:files:secrets']
        : []),
    ];
  if (operation === 'minecraft.config.save')
    return ['service:minecraft:configuration:view', 'service:minecraft:manage'];
  if (operation === 'minecraft.controls.save')
    return [
      'service:minecraft:diagnostics:view',
      'service:minecraft:configuration:view',
      'service:minecraft:manage',
    ];
  return ['service:minecraft:diagnostics:view', 'service:minecraft:manage'];
}
