import { BadRequestException, ConflictException } from '@nestjs/common';
import type {
  MinecraftExtensionAgentPlan,
  MinecraftExtensionsView,
} from '@shared/types';
import { minecraftExtensionSupport } from '@shared/types';

/** Local actions are bound to an exact inventory path, never an arbitrary file argument. */
export function extensionManagementPlan(
  snapshot: MinecraftExtensionsView,
  action: unknown,
  target: unknown,
): Pick<MinecraftExtensionAgentPlan, 'action' | 'target' | 'files' | 'remove'> {
  if (
    !['REMOVE', 'ENABLE', 'DISABLE'].includes(String(action)) ||
    typeof target !== 'string' ||
    !/^(?:plugins|mods)\/[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar(?:\.disabled)?$/.test(
      target,
    )
  )
    throw new BadRequestException('MC_INVALID_REQUEST');
  const file = snapshot.localFiles?.find((entry) => entry.path === target);
  if (!file) throw new ConflictException('MC_EXTENSION_FILE_MISSING');
  if (file.kind !== minecraftExtensionSupport(snapshot.detectedEngine)?.kind)
    throw new ConflictException('MC_EXTENSION_ENGINE_MISMATCH');
  if (
    (action === 'ENABLE' && file.enabled) ||
    (action === 'DISABLE' && !file.enabled)
  )
    throw new ConflictException('MC_EXTENSION_UP_TO_DATE');
  return {
    action: action as 'REMOVE' | 'ENABLE' | 'DISABLE',
    target,
    files: [],
    remove: action === 'REMOVE' ? [target] : [],
  };
}
