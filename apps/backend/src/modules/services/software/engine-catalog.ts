import type { EggManifest, ServiceSoftwareFamily } from '@shared/types';

export const MINECRAFT_ENGINES = [
  { id: 'vanilla', name: 'Vanilla', extensions: [] },
  { id: 'paper', name: 'Paper', extensions: ['plugins'] },
  // Folia plugins require explicit upstream compatibility; do not reuse Paper's catalog.
  { id: 'folia', name: 'Folia', extensions: [] },
  // Canvas shares Folia's region-threading boundary; arbitrary Paper plugins are not implied.
  { id: 'canvas', name: 'CanvasMC', extensions: [] },
  // SpongeAPI plugins are not compatible with the Bukkit extension catalog.
  { id: 'spongevanilla', name: 'SpongeVanilla', extensions: [] },
  // Hybrid loader/plugin compatibility is not equivalent to the standalone extension catalogs.
  { id: 'arclight', name: 'Arclight', extensions: [] },
  { id: 'fabric', name: 'Fabric', extensions: ['mods'] },
  { id: 'quilt', name: 'Quilt', extensions: ['mods'] },
  { id: 'spigot', name: 'Spigot', extensions: ['plugins'] },
  { id: 'purpur', name: 'Purpur', extensions: ['plugins'] },
  { id: 'forge', name: 'Forge', extensions: ['mods'] },
  { id: 'neoforge', name: 'NeoForge', extensions: ['mods'] },
  { id: 'custom', name: 'Custom JAR', extensions: [] },
] as const;
export const executableEngines = new Set([
  'vanilla',
  'paper',
  'folia',
  'canvas',
  'spongevanilla',
  'arclight',
  'fabric',
  'quilt',
  'spigot',
  'purpur',
  'forge',
  'neoforge',
]);
export function softwareFamily(
  manifest: EggManifest | null,
): ServiceSoftwareFamily {
  const mode = manifest?.catalog?.install.mode;
  if (mode === 'minecraft-proxy') return 'minecraft-proxy';
  return mode === 'minecraft'
    ? 'minecraft'
    : mode === 'steamcmd'
      ? 'steam'
      : mode === 'nodejs'
        ? 'nodejs'
        : mode === 'python'
          ? 'python'
          : 'other';
}
export function eggEngine(key: string, manifest: EggManifest | null): string {
  if (manifest?.catalog?.install.mode === 'native-archive')
    return 'native-game';
  if (manifest?.catalog?.install.mode === 'hytale') return 'hytale';
  const family = softwareFamily(manifest);
  if (family === 'minecraft-proxy')
    return manifest?.catalog?.proxy?.engine ?? 'velocity';
  if (family === 'minecraft')
    return (
      manifest?.catalog?.minecraft?.engine ?? key.split('.').pop() ?? 'vanilla'
    );
  return family === 'steam'
    ? (manifest?.catalog?.startup.mode ?? 'valheim')
    : family;
}
export function validateSoftwareTransition(
  before: string,
  after: string,
  action: string,
  keepData: boolean,
) {
  if (!keepData || action === 'RESTORE' || before === after) return;
  // Automatic world migration is intentionally limited to adapters with a tested path.
  if (
    !['vanilla', 'paper', 'fabric'].includes(before) ||
    !['vanilla', 'paper', 'fabric'].includes(after)
  )
    throw new Error('SOFTWARE_MIGRATION_UNSUPPORTED');
  if (before === 'paper' && after !== 'paper')
    throw new Error('SOFTWARE_WORLD_MIGRATION_REQUIRED');
  if (before === 'fabric' && after !== 'fabric')
    throw new Error('SOFTWARE_MODDED_WORLD_REQUIRES_RESET');
}
