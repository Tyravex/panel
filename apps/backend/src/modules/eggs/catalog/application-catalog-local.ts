import { ServiceUnavailableException } from '@nestjs/common';
import { readFile, lstat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

/** Development-only authoring preview; request parameters never choose a local file. */
export async function readLocalApplicationCatalog(
  file: string,
): Promise<unknown> {
  if (process.env.NODE_ENV !== 'development' || !isAbsolute(file))
    throw new ServiceUnavailableException(
      'Local application catalogs require development mode and an absolute configured path',
    );
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 * 1024)
      throw new Error('Invalid catalog file');
    const raw = await readFile(file, 'utf8');
    if (Buffer.byteLength(raw) > 1024 * 1024)
      throw new Error('Catalog too large');
    return JSON.parse(raw);
  } catch {
    throw new ServiceUnavailableException(
      'Local application catalog is unavailable',
    );
  }
}
