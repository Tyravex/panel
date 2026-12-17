import { isAbsolute, relative, resolve, sep } from 'node:path';

/** Registry paths identify one installer-owned package, never an arbitrary host directory. */
export function pluginPackageDirectory(
  root: string,
  id: string,
  storagePath: string,
) {
  if (!storagePath || isAbsolute(storagePath) || storagePath.includes('\\'))
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  const parts = storagePath.split('/');
  const prefix = `${id}-`;
  if (
    parts.length !== 2 ||
    parts[1] !== 'package' ||
    !parts[0].startsWith(prefix) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      parts[0].slice(prefix.length),
    )
  )
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  const directory = resolve(root, parts[0]);
  const path = relative(resolve(root), directory);
  if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path))
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  return directory;
}
