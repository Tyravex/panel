import { BadRequestException } from '@nestjs/common';
export const WORKSPACE_READS = [
  'files.list',
  'files.read',
  'files.tree',
  'files.readChunk',
  'runtime.status',
  'runtime.metrics',
  'runtime.logs',
  'runtime.preflight',
  'runtime.network',
  'runtime.command-status',
  'backup.list',
  'backup.read',
] as const;
export const WORKSPACE_WRITES = [
  'files.write',
  'files.mkdir',
  'files.rename',
  'files.remove',
  'files.copy',
  'files.archive',
  'files.extract',
  'backup.create',
  'backup.restore',
  'backup.remove',
] as const;
export type WorkspaceOperation =
  | (typeof WORKSPACE_READS)[number]
  | (typeof WORKSPACE_WRITES)[number];
export function isWorkspaceRead(operation: string) {
  return (WORKSPACE_READS as readonly string[]).includes(operation);
}
export function validateWorkspaceRequest(
  operation: string,
  args: Record<string, unknown>,
) {
  if (
    ![...WORKSPACE_READS, ...WORKSPACE_WRITES].includes(
      operation as WorkspaceOperation,
    )
  )
    throw new BadRequestException('Unsupported workspace operation');
  const allowed = [
    'path',
    'target',
    'expectedHash',
    'expectedRevision',
    'contentBase64',
    'backupId',
    'offset',
    'entries',
  ];
  if (
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    Object.keys(args).some((key) => !allowed.includes(key))
  )
    throw new BadRequestException('Unsupported workspace argument');
  for (const name of ['path', 'target'] as const)
    if (args[name] !== undefined) {
      const value = args[name];
      if (
        typeof value !== 'string' ||
        value.length > 512 ||
        !value.startsWith('/') ||
        value.includes('\\') ||
        [...value].some((character) => character.charCodeAt(0) <= 31) ||
        value.split('/').some((part) => part === '..' || part === '.')
      )
        throw new BadRequestException('Invalid service path');
    }
  if (
    args.backupId !== undefined &&
    (typeof args.backupId !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(args.backupId))
  )
    throw new BadRequestException('Invalid backup ID');
  if (
    args.offset !== undefined &&
    (!Number.isSafeInteger(args.offset) || (args.offset as number) < 0)
  )
    throw new BadRequestException('Invalid file offset');
  for (const key of ['expectedHash', 'expectedRevision'] as const)
    if (
      args[key] !== undefined &&
      (typeof args[key] !== 'string' || args[key].length > 128)
    )
      throw new BadRequestException('Invalid file revision');
  if (
    args.contentBase64 !== undefined &&
    (typeof args.contentBase64 !== 'string' ||
      args.contentBase64.length > 11200000)
  )
    throw new BadRequestException('File too large');
  if (args.entries !== undefined) {
    if (
      operation !== 'files.archive' ||
      !Array.isArray(args.entries) ||
      !args.entries.length ||
      args.entries.length > 1000
    )
      throw new BadRequestException('Invalid archive selection');
    const paths = new Set<string>();
    for (const raw of args.entries as unknown[]) {
      if (
        !raw ||
        typeof raw !== 'object' ||
        Array.isArray(raw) ||
        Object.keys(raw).some(
          (key) => !['path', 'expectedRevision'].includes(key),
        )
      )
        throw new BadRequestException('Invalid archive entry');
      const entry = raw as Record<string, unknown>;
      validateWorkspaceRequest('files.rename', {
        path: entry.path,
        expectedRevision: entry.expectedRevision,
      });
      if (
        typeof entry.path !== 'string' ||
        entry.path === '/' ||
        typeof entry.expectedRevision !== 'string' ||
        !entry.expectedRevision ||
        paths.has(entry.path)
      )
        throw new BadRequestException('Invalid archive entry');
      paths.add(entry.path);
    }
  }
  if (
    ['files.copy', 'files.extract'].includes(operation) &&
    (!args.path || !args.target || !args.expectedRevision)
  )
    throw new BadRequestException('Source, target and revision required');
  if (operation === 'files.archive' && (!args.entries || !args.target))
    throw new BadRequestException('Archive selection and target required');
}
