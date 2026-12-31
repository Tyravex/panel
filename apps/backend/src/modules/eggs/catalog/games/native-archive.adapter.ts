import { BadRequestException } from '@nestjs/common';
import { nativeArchiveRecipe, nativeArchiveNetwork } from '@shared/types';
import { adaptCompiledGame } from './compiled-game.adapter';

/** A catalog may describe a reviewed artifact, but cannot change its URL, digest, size or executable. */
export function adaptNativeArchive(raw: Record<string, unknown>) {
  const recipe = nativeArchiveRecipe((raw.metadata as { id?: string })?.id);
  if (!recipe) throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  return adaptCompiledGame(
    raw,
    recipe,
    {
      kind: 'native-archive',
      game: recipe.id,
      artifact: recipe.artifact,
      ...(recipe.javaMajor ? { javaMajor: recipe.javaMajor } : {}),
      ...(recipe.dotnetMajor ? { dotnetMajor: recipe.dotnetMajor } : {}),
      ...(recipe.supportArtifact
        ? { supportArtifact: recipe.supportArtifact }
        : {}),
      ...(recipe.configurationArtifact
        ? { configurationArtifact: recipe.configurationArtifact }
        : {}),
      platform: 'linux',
      architecture: 'amd64',
      ...(recipe.terminal ? { terminal: true } : {}),
      ...(recipe.consoleInput ? { consoleInput: true } : {}),
      stopSignal: recipe.stopSignal,
      ...(recipe.stopCommand ? { stopCommand: recipe.stopCommand } : {}),
      stopTimeoutSeconds: recipe.stopTimeoutSeconds,
    },
    nativeArchiveNetwork(recipe),
    'native-archive',
    'native-game',
  );
}
