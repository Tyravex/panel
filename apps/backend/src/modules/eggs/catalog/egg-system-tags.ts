import type { EggManifest, EggTag } from '@shared/types';
import {
  NATIVE_ARCHIVE_RECIPES,
  nativeArchiveRecipe,
  STEAM_GAME_RECIPES,
  steamGameRecipe,
} from '@shared/types';
import type { Prisma } from '@prisma/client';

// Variant tags use known recipes rather than guessing from editable display names.
const VANILLA_EGG_KEYS = [
  'tyravex.minecraft.java.vanilla',
  'tyravex.valheim.vanilla',
  'tyravex.hytale.vanilla',
  'tyravex.sevendaystodie.vanilla',
  ...STEAM_GAME_RECIPES.map((recipe) => recipe.eggKey),
  ...NATIVE_ARCHIVE_RECIPES.map((recipe) => recipe.eggKey),
];
// Register a key here when its executable modded recipe is supported.
const MODDED_EGG_KEYS = ['fabric', 'quilt', 'forge', 'neoforge'].map(
  (engine) => `tyravex.minecraft.java.${engine}`,
);

export const SYSTEM_EGG_TAGS: EggTag[] = [
  ...[...STEAM_GAME_RECIPES, ...NATIVE_ARCHIVE_RECIPES].map((recipe) => ({
    id: `system:${recipe.id}`,
    name: recipe.name,
    color: 'slate' as const,
    system: true,
    ownerId: null,
  })),
  {
    id: 'system:hytale',
    name: 'Hytale',
    color: 'slate',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:7-days-to-die',
    name: '7 Days to Die',
    color: 'slate',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:discord-bot',
    name: 'Discord Bot',
    color: 'violet',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:telegram-bot',
    name: 'Telegram Bot',
    color: 'cyan',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:minecraft',
    name: 'Minecraft',
    color: 'slate',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:valheim',
    name: 'Valheim',
    color: 'slate',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:steamcmd',
    name: 'SteamCMD',
    color: 'amber',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:vanilla',
    name: 'Vanilla',
    color: 'green',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:modded',
    name: 'Modded',
    color: 'rose',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:nodejs',
    name: 'Node.js',
    color: 'green',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:python',
    name: 'Python',
    color: 'blue',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:game-server',
    name: 'Game server',
    color: 'amber',
    system: true,
    ownerId: null,
  },
  {
    id: 'system:application',
    name: 'Application',
    color: 'amber',
    system: true,
    ownerId: null,
  },
];

export function systemTagFilter(id: string): Prisma.EggWhereInput | null {
  const recipe = [...STEAM_GAME_RECIPES, ...NATIVE_ARCHIVE_RECIPES].find(
    (r) => id === `system:${r.id}`,
  );
  if (recipe) return { key: recipe.eggKey };
  const category = (key: string): Prisma.EggWhereInput => ({
    manifest: { path: ['category'], equals: key },
  });
  switch (id) {
    case 'system:discord-bot':
      return category('discord_bot');
    case 'system:telegram-bot':
      return category('telegram_bot');
    case 'system:game-server':
      return category('server');
    case 'system:application':
      return category('other');
    case 'system:valheim':
      return { key: 'tyravex.valheim.vanilla' };
    case 'system:hytale':
      return { key: 'tyravex.hytale.vanilla' };
    case 'system:7-days-to-die':
      return { key: 'tyravex.sevendaystodie.vanilla' };
    case 'system:steamcmd':
      return {
        manifest: { path: ['catalog', 'install', 'mode'], equals: 'steamcmd' },
      };
    case 'system:vanilla':
      return { key: { in: VANILLA_EGG_KEYS } };
    case 'system:modded':
      return { key: { in: MODDED_EGG_KEYS } };
    case 'system:minecraft':
      return {
        OR: [
          { key: { contains: 'minecraft', mode: 'insensitive' } },
          { name: { contains: 'minecraft', mode: 'insensitive' } },
        ],
      };
    case 'system:nodejs':
      return {
        OR: [
          {
            manifest: {
              path: ['catalog', 'install', 'mode'],
              equals: 'nodejs',
            },
          },
          {
            manifest: {
              path: ['runtime', 'image'],
              string_starts_with: 'node:',
            },
          },
        ],
      };
    case 'system:python':
      return {
        OR: [
          {
            manifest: {
              path: ['catalog', 'install', 'mode'],
              equals: 'python',
            },
          },
          {
            manifest: {
              path: ['runtime', 'image'],
              string_starts_with: 'python:',
            },
          },
        ],
      };
    default:
      return null;
  }
}

export function inferSystemEggTags(
  key: string,
  name: string,
  manifest: EggManifest,
): EggTag[] {
  const ids = new Set<string>();
  const recipe = steamGameRecipe(key) ?? nativeArchiveRecipe(key);
  if (recipe) ids.add(`system:${recipe.id}`);
  const categoryTag = {
    discord_bot: 'discord-bot',
    telegram_bot: 'telegram-bot',
    server: 'game-server',
    other: 'application',
  }[manifest.category];
  if (categoryTag) ids.add(`system:${categoryTag}`);
  if (key === 'tyravex.valheim.vanilla') ids.add('system:valheim');
  if (key === 'tyravex.hytale.vanilla') ids.add('system:hytale');
  if (key === 'tyravex.sevendaystodie.vanilla') ids.add('system:7-days-to-die');
  if (manifest.catalog?.install.mode === 'steamcmd') ids.add('system:steamcmd');
  if (VANILLA_EGG_KEYS.includes(key)) ids.add('system:vanilla');
  if (MODDED_EGG_KEYS.includes(key)) ids.add('system:modded');
  if (/minecraft/i.test(`${key} ${name}`)) ids.add('system:minecraft');
  if (
    manifest.catalog?.install.mode === 'nodejs' ||
    manifest.runtime?.image?.startsWith('node:')
  )
    ids.add('system:nodejs');
  if (
    manifest.catalog?.install.mode === 'python' ||
    manifest.runtime?.image?.startsWith('python:')
  )
    ids.add('system:python');
  return SYSTEM_EGG_TAGS.filter((tag) => ids.has(tag.id));
}

export function newerEggVersion(next: string, current: string): boolean {
  if (!/^\d+\.\d+\.\d+$/.test(next) || !/^\d+\.\d+\.\d+$/.test(current))
    return false;
  const a = next.split('.').map(BigInt);
  const b = current.split('.').map(BigInt);
  for (let index = 0; index < 3; index++) {
    if (a[index] > b[index]) return true;
    if (a[index] < b[index]) return false;
  }
  return false;
}
