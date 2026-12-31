import { ForbiddenException } from '@nestjs/common';
import {
  resolveServiceAccess,
  type AccessDatabase,
} from './service-access.service';
import { minecraftWorkspacePermissions } from './minecraft-workspace.policy';

export function isSensitiveServicePath(path: string): boolean {
  const segments = path.toLowerCase().split('/');
  return segments.some(
    (part) =>
      part === '.env' ||
      part.startsWith('.env.') ||
      ['.ssh', '.git', '.npmrc', '.pypirc', 'server.properties'].includes(
        part,
      ) ||
      /^id_(?:rsa|dsa|ecdsa|ed25519)$/.test(part) ||
      /(?:secret|credential|password|token)/.test(part) ||
      /\.(?:pem|key|p12|pfx|jks|keystore)$/.test(part),
  );
}

export function workspacePermissions(
  operation: string,
  args: Record<string, unknown> = {},
): string[] {
  if (operation === 'rust.wipe')
    return [
      'service:view',
      'service:schedules:manage',
      'service:files:write',
      'service:files:secrets',
      'service:backups:view',
      'service:backups:create',
      'service:power:stop',
    ];
  if (operation.startsWith('minecraft.'))
    return ['service:view', ...minecraftWorkspacePermissions(operation, args)];
  const permission =
    operation === 'runtime.input'
      ? 'service:console:send'
      : ['runtime.logs', 'runtime.console'].includes(operation)
        ? 'service:console:view'
        : operation === 'runtime.network'
          ? 'service:network:view'
          : operation === 'runtime.preflight'
            ? 'service:settings:view'
            : operation === 'software.detect'
              ? 'service:software:view'
              : operation === 'software.apply'
                ? 'service:software:manage'
                : ['backup.list', 'backup.check'].includes(operation)
                  ? 'service:backups:view'
                  : operation === 'backup.read'
                    ? 'service:backups:download'
                    : operation === 'backup.create'
                      ? 'service:backups:create'
                      : operation === 'backup.restore'
                        ? 'service:backups:restore'
                        : ['backup.remove', 'backup.prune'].includes(operation)
                          ? 'service:backups:delete'
                          : operation.startsWith('files.')
                            ? [
                                'files.list',
                                'files.tree',
                                'files.read',
                                'files.readChunk',
                              ].includes(operation)
                              ? 'service:files:read'
                              : 'service:files:write'
                            : 'service:view';
  const required = ['service:view', permission];
  const paths = [
    args.path,
    args.target,
    ...(Array.isArray(args.entries)
      ? args.entries.map((entry: { path?: string }) => entry.path)
      : []),
  ];
  // Archives, copies and backups can reveal secrets indirectly through an innocuous target name.
  if (
    paths.some(
      (path) => typeof path === 'string' && isSensitiveServicePath(path),
    ) ||
    [
      'files.copy',
      'files.rename',
      'files.remove',
      'files.archive',
      'files.extract',
      'backup.read',
      'backup.restore',
    ].includes(operation) ||
    (['files.read', 'files.readChunk'].includes(operation) &&
      typeof args.path === 'string' &&
      /\.(zip|tar|gz|7z|rar|bak)$/i.test(args.path))
  )
    required.push('service:files:secrets');
  return [...new Set(required)];
}

export async function assertWorkspaceServicePermission(
  db: AccessDatabase,
  actorId: number,
  serviceId: string,
  operation: string,
  args: Record<string, unknown> = {},
  administrative = false,
  originalOwnerId?: number,
) {
  const access = await resolveServiceAccess(
    db,
    actorId,
    serviceId,
    workspacePermissions(operation, args),
    administrative,
  );
  if (originalOwnerId !== undefined && access.ownerId !== originalOwnerId)
    throw new ForbiddenException('Workspace ownership changed');
  return access;
}
