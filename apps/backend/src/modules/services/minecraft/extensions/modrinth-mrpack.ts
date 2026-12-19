import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import type { MinecraftExtensionFile } from '@shared/types';

const MAX_PACK = 64 * 1024 * 1024,
  MAX_OVERRIDES = 2 * 1024 * 1024;
export const safePackDestination = (name: string) =>
  name.length <= 240 &&
  !name.includes('\\') &&
  !name
    .split('/')
    .some(
      (part) => !part || part === '.' || part === '..' || part.startsWith('.'),
    ) &&
  /^(?:mods\/[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar|(?:config|defaultconfigs|kubejs|scripts)\/[A-Za-z0-9_+./ -]+)$/.test(
    name,
  );
const clientOnlyPath = (name: string) =>
  ['options.txt', 'optionsof.txt', 'optionsshaders.txt', 'icon.png'].includes(
    name,
  ) || /^(?:resourcepacks|shaderpacks|screenshots)\//.test(name);
const safeDownload = (raw: string) => {
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      url.host === 'cdn.modrinth.com' &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith('/data/')
    );
  } catch {
    return false;
  }
};
export async function fetchModrinthPack(
  url: string,
  size: number,
  sha512: string,
) {
  if (
    !safeDownload(url) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > MAX_PACK ||
    !/^[a-f0-9]{128}$/.test(sha512)
  )
    throw new ConflictException('MC_MODPACK_INVALID');
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'User-Agent': 'Tyravex-Panel/1 (Minecraft extensions)' },
  });
  if (!response.ok || !response.body)
    throw new ConflictException('MC_EXTENSION_DOWNLOAD_FAILED');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
    bytes += part.length;
    if (bytes > size) throw new ConflictException('MC_MODPACK_TOO_LARGE');
    chunks.push(Buffer.from(part));
  }
  const data = Buffer.concat(chunks);
  if (
    bytes !== size ||
    createHash('sha512').update(data).digest('hex') !== sha512
  )
    throw new ConflictException('MC_EXTENSION_CHECKSUM_MISMATCH');
  return data;
}

// Read central sizes before JSZip inflates any entry, bounding malicious zip archives.
function zipSizes(data: Buffer) {
  const sizes = new Map<string, number>();
  const endRecord = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (
    endRecord < 0 ||
    endRecord + 22 > data.length ||
    endRecord + 22 + data.readUInt16LE(endRecord + 20) !== data.length ||
    data.readUInt16LE(endRecord + 4) !== 0 ||
    data.readUInt16LE(endRecord + 6) !== 0
  )
    throw new ConflictException('MC_MODPACK_INVALID');
  const count = data.readUInt16LE(endRecord + 10),
    centralBytes = data.readUInt32LE(endRecord + 12);
  let cursor = data.readUInt32LE(endRecord + 16);
  const centralEnd = cursor + centralBytes;
  if (count < 1 || count > 1000 || centralEnd !== endRecord)
    throw new ConflictException('MC_MODPACK_INVALID');
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > centralEnd || data.readUInt32LE(cursor) !== 0x02014b50)
      throw new ConflictException('MC_MODPACK_INVALID');
    const bytes = data.readUInt32LE(cursor + 24),
      nameBytes = data.readUInt16LE(cursor + 28),
      extra = data.readUInt16LE(cursor + 30),
      comment = data.readUInt16LE(cursor + 32);
    const end = cursor + 46 + nameBytes + extra + comment;
    if (end > centralEnd || bytes > MAX_OVERRIDES)
      throw new ConflictException('MC_MODPACK_TOO_LARGE');
    const name = data.toString('utf8', cursor + 46, cursor + 46 + nameBytes);
    if (sizes.has(name)) throw new ConflictException('MC_MODPACK_INVALID');
    sizes.set(name, bytes);
    cursor = end;
  }
  if (cursor !== centralEnd) throw new ConflictException('MC_MODPACK_INVALID');
  if (
    !sizes.size ||
    [...sizes.values()].reduce((sum, size) => sum + size, 0) > 16 * 1024 * 1024
  )
    throw new ConflictException('MC_MODPACK_TOO_LARGE');
  return sizes;
}

export async function resolveMrpack(
  data: Buffer,
  identity: {
    engine: string;
    gameVersion: string;
    engineVersion?: string | null;
  },
  projectId: string,
  versionId: string,
): Promise<{ files: MinecraftExtensionFile[]; loaderVersion: string }> {
  const sizes = zipSizes(data),
    archive = await JSZip.loadAsync(data).catch(() => {
      throw new ConflictException('MC_MODPACK_INVALID');
    });
  const manifestEntry = archive.file('modrinth.index.json');
  if (
    !manifestEntry ||
    (sizes.get('modrinth.index.json') ?? Infinity) > 1024 * 1024
  )
    throw new ConflictException('MC_MODPACK_INVALID');
  const manifest = await manifestEntry
    .async('string')
    .then(
      (text: string) =>
        JSON.parse(text) as {
          formatVersion: number;
          game: string;
          dependencies: Record<string, string>;
          files: {
            path: string;
            hashes: { sha512?: string };
            env?: { server?: string };
            downloads: string[];
            fileSize: number;
          }[];
        },
    )
    .catch(() => {
      throw new ConflictException('MC_MODPACK_INVALID');
    });
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    manifest.formatVersion !== 1 ||
    manifest.game !== 'minecraft' ||
    manifest.dependencies?.minecraft !== identity.gameVersion ||
    !Array.isArray(manifest.files) ||
    manifest.files.length > 512
  )
    throw new ConflictException('MC_MODPACK_INCOMPATIBLE');
  const loaderKey = {
    fabric: 'fabric-loader',
    forge: 'forge',
    neoforge: 'neoforge',
  }[identity.engine];
  const loaderVersion = loaderKey && manifest.dependencies[loaderKey];
  if (
    !loaderVersion ||
    typeof loaderVersion !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(loaderVersion)
  )
    throw new ConflictException('MC_MODPACK_INVALID');
  if (!identity.engineVersion || loaderVersion !== identity.engineVersion)
    throw new ConflictException({
      message: 'MC_MODPACK_LOADER_VERSION_REQUIRED',
      requirements: {
        engine: identity.engine,
        gameVersion: identity.gameVersion,
        loaderVersion,
      },
    });
  const files = new Map<string, MinecraftExtensionFile>();
  for (const entry of manifest.files) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.path !== 'string' ||
      (entry.env?.server !== undefined &&
        !['required', 'optional', 'unsupported'].includes(entry.env.server))
    )
      throw new ConflictException('MC_MODPACK_INVALID');
    if (entry.env?.server === 'unsupported') continue;
    if (clientOnlyPath(entry.path)) continue;
    if (
      !safePackDestination(entry.path) ||
      !/^[a-f0-9]{128}$/.test(entry.hashes?.sha512 ?? '') ||
      !Number.isSafeInteger(entry.fileSize) ||
      entry.fileSize < 1 ||
      entry.fileSize > 256 * 1024 * 1024
    )
      throw new ConflictException('MC_MODPACK_FILE_UNSUPPORTED');
    const url = Array.isArray(entry.downloads)
      ? entry.downloads.find(
          (download) => typeof download === 'string' && safeDownload(download),
        )
      : undefined;
    if (!url) throw new ConflictException('MC_EXTENSION_SOURCE_UNTRUSTED');
    if (files.has(entry.path))
      throw new ConflictException('MC_MODPACK_INVALID');
    files.set(entry.path, {
      projectId,
      versionId,
      kind: entry.path.startsWith('mods/') ? 'mod' : 'config',
      filename: entry.path.split('/').pop()!,
      destination: entry.path,
      sha512: entry.hashes.sha512!,
      size: entry.fileSize,
      url,
    });
  }
  let overrideBytes = 0;
  for (const prefix of ['overrides/', 'server-overrides/']) {
    for (const [name, entry] of Object.entries(archive.files)) {
      if (entry.dir || !name.startsWith(prefix)) continue;
      const destination = name.slice(prefix.length),
        size = sizes.get(name);
      if (prefix === 'overrides/' && clientOnlyPath(destination)) continue;
      if (
        !safePackDestination(destination) ||
        size === undefined ||
        size > MAX_OVERRIDES
      )
        throw new ConflictException('MC_MODPACK_FILE_UNSUPPORTED');
      const content = await entry.async('nodebuffer');
      overrideBytes += content.length;
      if (content.length !== size || overrideBytes > MAX_OVERRIDES)
        throw new ConflictException('MC_MODPACK_TOO_LARGE');
      files.set(destination, {
        projectId,
        versionId,
        kind: destination.startsWith('mods/') ? 'mod' : 'config',
        filename: destination.split('/').pop()!,
        destination,
        size,
        sha512: createHash('sha512').update(content).digest('hex'),
        url: '',
        contentBase64: content.toString('base64'),
      });
    }
  }
  if (
    !files.size ||
    files.size > 256 ||
    [...files.values()].reduce((sum, file) => sum + file.size, 0) >
      1024 * 1024 * 1024
  )
    throw new ConflictException('MC_MODPACK_TOO_LARGE');
  return { files: [...files.values()], loaderVersion };
}
