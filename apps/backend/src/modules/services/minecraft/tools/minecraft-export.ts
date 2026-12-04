import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import type { PrismaService } from '@/prisma/prisma.service';
import { decryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import type { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import { resolveServiceAccess } from '../../access/service-access.service';
export async function streamMinecraftExport(
  db: PrismaService,
  workspace: ServiceWorkspaceBroker,
  actor: number,
  serviceId: string,
  id: string,
  response: Response,
  admin: boolean,
) {
  const row = await db.serviceWorkspaceOperation.findFirst({
    where: {
      id,
      serviceId,
      operation: 'minecraft.world.export',
      status: 'COMPLETED',
    },
  });
  if (!row?.resultEncrypted) throw new NotFoundException('MC_EXPORT_NOT_FOUND');
  const payload = decryptServiceEnvironment(
    `workspace:${serviceId}`,
    row.resultEncrypted,
  ).payload;
  let path: unknown;
  try {
    const parsed = JSON.parse(payload) as { data?: { downloadPath?: unknown } };
    path = parsed.data?.downloadPath;
  } catch {
    throw new NotFoundException('MC_EXPORT_NOT_FOUND');
  }
  if (
    typeof path !== 'string' ||
    !/^\/\.tyravex-world-exports\/[a-f0-9-]{36}\.zip$/.test(path)
  )
    throw new ForbiddenException('MC_EXPORT_NOT_FOUND');
  let offset = 0,
    revision: string | undefined,
    total: number | undefined;
  const authorize = () =>
    resolveServiceAccess(
      db,
      actor,
      serviceId,
      [
        'service:view',
        'service:minecraft:worlds:view',
        'service:files:read',
        'service:files:secrets',
      ],
      admin,
    );
  while (!response.destroyed) {
    await authorize();
    const result = await workspace.execute(
      actor,
      serviceId,
      'files.readChunk',
      { path, offset, ...(revision ? { expectedRevision: revision } : {}) },
      admin,
      undefined,
      undefined,
      undefined,
      admin ? ['service:read:any'] : undefined,
    );
    await authorize();
    if (
      typeof result.contentBase64 !== 'string' ||
      typeof result.revision !== 'string' ||
      typeof result.bytes !== 'number' ||
      !Number.isSafeInteger(result.bytes) ||
      result.bytes < 0 ||
      (total !== undefined && total !== result.bytes) ||
      (revision && result.revision !== revision)
    )
      throw new ForbiddenException('FILE_REVISION_CHANGED');
    const buffer = Buffer.from(result.contentBase64, 'base64');
    if (buffer.length > 4 * 1024 * 1024)
      throw new ForbiddenException('MC_EXPORT_INVALID');
    if (!offset) {
      revision = result.revision;
      total = result.bytes;
      response
        .type('application/zip')
        .attachment('minecraft-world.zip')
        .setHeader('Content-Length', total);
      response.setHeader('Cache-Control', 'no-store');
    }
    if (offset + buffer.length > total! || (!buffer.length && offset !== total))
      throw new ForbiddenException('MC_EXPORT_INVALID');
    if (!buffer.length) break;
    if (!response.write(buffer))
      await new Promise<void>((resolve) => {
        const done = () => {
          response.off('drain', done);
          response.off('close', done);
          resolve();
        };
        response.once('drain', done);
        response.once('close', done);
      });
    offset += buffer.length;
    if (offset >= total!) break;
  }
  response.end();
}
