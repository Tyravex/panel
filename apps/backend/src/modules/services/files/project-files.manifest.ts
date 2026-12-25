import type { ProjectFilesManifest } from '@shared/types';
export type { ProjectFile, ProjectFilesManifest } from '@shared/types';
import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ServiceFilesProject, ServiceInstallCatalog } from '@shared/types';

export const MAX_PROJECT_BYTES = 32 * 1024 * 1024;
export const MAX_PROJECT_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_PROJECT_FILES = 512;
const hash = /^[a-f0-9]{64}$/;

export function validProjectPath(path: unknown): path is string {
  if (
    typeof path !== 'string' ||
    path.length > 200 ||
    !/^[A-Za-z0-9_.@()+ -]+(?:\/[A-Za-z0-9_.@()+ -]+)*$/.test(path)
  )
    return false;
  return path
    .split('/')
    .every(
      (part) =>
        part !== '.' &&
        part !== '..' &&
        !/[. ]$/.test(part) &&
        !/^(?:\.git|node_modules|\.venv)$/i.test(part) &&
        !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part),
    );
}

export function readFilesManifest(raw: unknown): ProjectFilesManifest | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException('Invalid project file manifest');
  const value = raw as ProjectFilesManifest;
  if (
    Object.keys(value).some((key) => !['revision', 'files'].includes(key)) ||
    !/^[a-f0-9-]{36}$/.test(value.revision) ||
    !Array.isArray(value.files) ||
    value.files.length > MAX_PROJECT_FILES
  )
    throw new BadRequestException('Invalid project file manifest');
  const paths = new Set<string>();
  let bytes = 0;
  for (const file of value.files) {
    if (
      !file ||
      typeof file !== 'object' ||
      Object.keys(file).some(
        (key) => !['path', 'size', 'sha256'].includes(key),
      ) ||
      !validProjectPath(file.path) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      file.size > MAX_PROJECT_FILE_BYTES ||
      !hash.test(file.sha256) ||
      paths.has(file.path.toLowerCase())
    )
      throw new BadRequestException('Invalid project file entry');
    const key = file.path.toLowerCase();
    if (
      [...paths].some(
        (entry) => key.startsWith(entry + '/') || entry.startsWith(key + '/'),
      )
    )
      throw new BadRequestException('Conflicting project paths');
    paths.add(key);
    bytes += file.size;
  }
  if (bytes > MAX_PROJECT_BYTES)
    throw new BadRequestException('Project exceeds 32 MiB');
  return {
    revision: value.revision,
    files: [...value.files].sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
    ),
  };
}

export function emptyFilesManifest(): ProjectFilesManifest {
  return { revision: '00000000-0000-0000-0000-000000000000', files: [] };
}

export function filesDescriptor(
  manifest: ProjectFilesManifest,
): ServiceFilesProject {
  const sorted = readFilesManifest(manifest)!;
  const digest = createHash('sha256')
    .update(
      sorted.files
        .map((file) => `${file.path}\0${file.size}\0${file.sha256}\n`)
        .join(''),
    )
    .digest('hex');
  return {
    kind: 'files',
    bundleId: sorted.revision,
    sha256: digest,
    fileCount: sorted.files.length,
    totalBytes: sorted.files.reduce((sum, file) => sum + file.size, 0),
    subdirectory: '.',
  };
}

export function fileProjectBlockers(
  manifest: ProjectFilesManifest | null,
  catalog: ServiceInstallCatalog | null,
  packageJson?: string,
): string[] {
  if (!manifest?.files.length) return ['PROJECT_FILES_REQUIRED'];
  if (!catalog) return [];
  const paths = new Set(manifest.files.map((file) => file.path));
  if (catalog.install.mode === 'nodejs') {
    if (!paths.has('package.json')) return ['PROJECT_PACKAGE_REQUIRED'];
    if (packageJson !== undefined) {
      let pkg: unknown;
      try {
        pkg = JSON.parse(packageJson);
      } catch {
        return ['PROJECT_PACKAGE_INVALID'];
      }
      if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg))
        return ['PROJECT_PACKAGE_INVALID'];
      const scripts =
        'scripts' in pkg &&
        pkg.scripts &&
        typeof pkg.scripts === 'object' &&
        !Array.isArray(pkg.scripts)
          ? (pkg.scripts as Record<string, unknown>)
          : {};
      if (
        catalog.startup.mode === 'npm-start' &&
        (typeof scripts.start !== 'string' || !scripts.start.trim())
      )
        return ['PROJECT_START_SCRIPT_REQUIRED'];
      if (
        catalog.startup.mode === 'node-file' &&
        !paths.has(catalog.startup.entrypoint!) &&
        typeof scripts.build !== 'string'
      )
        return ['PROJECT_ENTRYPOINT_REQUIRED'];
    }
    if (
      catalog.install.packageManager === 'pnpm' &&
      !paths.has('pnpm-lock.yaml')
    )
      return ['PROJECT_LOCKFILE_REQUIRED'];
  } else if (!paths.has(catalog.startup.entrypoint!))
    return ['PROJECT_ENTRYPOINT_REQUIRED'];
  return [];
}
