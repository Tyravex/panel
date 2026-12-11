import { TextDecoder } from 'node:util';
import { readPluginFile } from '../storage/plugin-file-reader';

/** Use the existing path, symlink, regular-file and size protections for optional metadata. */
export async function readPresentationManifest(
  storagePath: string,
): Promise<unknown> {
  const content = await readPluginFile(
    `${storagePath}/manifest.json`,
    64 * 1024,
  );
  return JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(content),
  ) as unknown;
}
