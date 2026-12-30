import { BadRequestException } from '@nestjs/common';
import { validateValheimEnvironment } from '../steam/valheim-configuration';
import {
  nativeArchiveRecipe,
  nativeArchiveEnvironment,
  steamGameRecipe,
  steamGameEnvironment,
} from '@shared/types';

/** Reject unsafe overrides before a snapshot or a Docker command is created. */
export function validateGameEnvironment(
  mode: string,
  values: Record<string, string>,
  eggKey?: string,
) {
  if (mode === 'native-game') {
    const recipe = nativeArchiveRecipe(eggKey);
    if (!recipe) throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
    try {
      nativeArchiveEnvironment(recipe, values);
    } catch {
      throw new BadRequestException('NATIVE_GAME_CONFIGURATION_INVALID');
    }
    return;
  }
  if (mode === 'steam-game') {
    const recipe = steamGameRecipe(eggKey);
    if (!recipe) throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
    try {
      steamGameEnvironment(recipe, values);
    } catch {
      throw new BadRequestException('STEAM_GAME_CONFIGURATION_INVALID');
    }
    return;
  }
  if (mode === 'valheim') return validateValheimEnvironment(values);
  if (mode === 'hytale') {
    if (!['release', 'pre-release'].includes(values.HYTALE_PATCHLINE))
      throw new BadRequestException('HYTALE_PATCHLINE_INVALID');
    return;
  }
  if (mode !== '7-days-to-die')
    throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  if (
    !values.SDTD_SERVER_NAME?.trim() ||
    Buffer.byteLength(values.SDTD_SERVER_NAME) > 64 ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(values.SDTD_GAME_NAME ?? '') ||
    !/^[A-Za-z0-9_ -]{1,64}$/.test(values.SDTD_WORLD ?? '') ||
    !/^(?:[1-9]|[1-5][0-9]|6[0-4])$/.test(values.SDTD_MAX_PLAYERS ?? '') ||
    !/^(?:public|latest_experimental|(?:alpha|v)?[0-9][A-Za-z0-9_.-]{0,62})$/.test(
      values.SDTD_BRANCH ?? '',
    ) ||
    !['epic', 'steam-only'].includes(values.SDTD_PLATFORM ?? 'epic') ||
    Buffer.byteLength(values.SDTD_PASSWORD ?? '') > 128 ||
    Object.values(values).some((value) => /[\r\n\0]/.test(value))
  )
    throw new BadRequestException('SEVEN_DAYS_CONFIGURATION_INVALID');
}
