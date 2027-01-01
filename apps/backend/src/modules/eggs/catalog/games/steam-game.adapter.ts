import { BadRequestException } from '@nestjs/common';
import { steamGameRecipe, steamGameNetwork } from '@shared/types';
import { adaptCompiledGame } from './compiled-game.adapter';

/** Select executable behavior only from the compiled Steam recipe registry. */
export function adaptSteamGame(raw: Record<string, unknown>) {
  const recipe = steamGameRecipe((raw.metadata as { id?: string })?.id);
  if (!recipe) throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  return adaptCompiledGame(
    raw,
    recipe,
    {
      kind: 'steamcmd',
      game: recipe.id,
      appId: recipe.appId,
      login: 'anonymous',
      branch: recipe.installBranch ?? 'public',
      platform: 'linux',
      architecture: 'amd64',
      ...(recipe.stopCommand ? { stopCommand: recipe.stopCommand } : {}),
      ...(recipe.terminal ? { terminal: true } : {}),
      stopSignal: recipe.stopSignal,
      stopTimeoutSeconds: recipe.stopTimeoutSeconds,
    },
    steamGameNetwork(recipe),
    'steamcmd',
    'steam-game',
  );
}
