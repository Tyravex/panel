import type { ServiceTransfer } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import {
  transferError,
  transferObject,
  TRANSFER_MAX_BYTES,
  TRANSFER_CHUNK_BYTES,
} from './transfer-contract';
interface TransferCopyContext {
  db: PrismaService;
  workerId: string;
  current(id: string): Promise<ServiceTransfer>;
  phase(id: string, phase: string): Promise<void>;
  step(
    row: ServiceTransfer,
    nodeId: string,
    name: string,
    input: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
}
/** Durable byte offsets precede chunk deletion, so recovery cannot silently skip an unacknowledged write. */
export async function copyTransferArchives(
  context: TransferCopyContext,
  row: ServiceTransfer,
) {
  await context.phase(row.id, 'EXPORTING');
  const archives: Array<{
    scope: string;
    backup: Record<string, unknown>;
  }> = [];
  for (const scope of row.copyBackups ? ['data', 'backups'] : ['data']) {
    const archive = await context.step(
      row,
      row.sourceNodeId,
      `export:${scope}`,
      { action: 'export', scope },
    );
    if (
      !transferObject(archive.backup) ||
      !Number.isSafeInteger(archive.backup.bytes) ||
      Number(archive.backup.bytes) < 1 ||
      Number(archive.backup.bytes) > TRANSFER_MAX_BYTES + 512 * 1024 ** 2
    )
      transferError('TRANSFER_RESULT_INVALID');
    archives.push({ scope, backup: archive.backup });
  }
  const total = archives.reduce(
    (sum, item) => sum + Number(item.backup.bytes),
    0,
  );
  await context.db.serviceTransfer.updateMany({
    where: { id: row.id, status: 'RUNNING', workerId: context.workerId },
    data: { totalBytes: BigInt(total) },
  });
  let before = 0;
  for (const archive of archives) {
    await context.phase(row.id, 'COPYING');
    const state = await context.current(row.id);
    let offset = Math.max(
      0,
      Math.min(
        Number(archive.backup.bytes),
        Number(state.copiedBytes) - before,
      ),
    );
    while (offset < Number(archive.backup.bytes)) {
      await context.current(row.id);
      const readStep = `read:${archive.scope}:${offset}`,
        writeStep = `write:${archive.scope}:${offset}`;
      const chunk = await context.step(row, row.sourceNodeId, readStep, {
        action: 'read',
        scope: archive.scope,
        backup: archive.backup,
        offset,
      });
      if (
        typeof chunk.contentBase64 !== 'string' ||
        chunk.contentBase64.length > Math.ceil(TRANSFER_CHUNK_BYTES / 3) * 4 ||
        chunk.offset !== offset
      )
        transferError('TRANSFER_CHUNK_INVALID');
      const bytes = Buffer.from(chunk.contentBase64, 'base64');
      if (
        !bytes.length ||
        bytes.length > TRANSFER_CHUNK_BYTES ||
        bytes.toString('base64') !== chunk.contentBase64 ||
        offset + bytes.length > Number(archive.backup.bytes)
      )
        transferError('TRANSFER_CHUNK_INVALID');
      const receipt = await context.step(row, row.targetNodeId, writeStep, {
        action: 'write',
        scope: archive.scope,
        backup: archive.backup,
        offset,
        contentBase64: chunk.contentBase64,
      });
      if (receipt.offset !== offset + bytes.length)
        transferError('TRANSFER_CHUNK_INVALID');
      offset += bytes.length;
      const saved = await context.db.serviceTransfer.updateMany({
        where: { id: row.id, status: 'RUNNING', workerId: context.workerId },
        data: { copiedBytes: BigInt(before + offset) },
      });
      if (!saved.count) transferError('TRANSFER_WORKER_CHANGED');
      // Progress is durable before dropping encrypted chunk payloads. Resume starts at this exact offset.
      await context.db.serviceTransferCommand.deleteMany({
        where: {
          transferId: row.id,
          step: { in: [readStep, writeStep] },
          status: 'COMPLETED',
        },
      });
    }
    await context.phase(row.id, 'VERIFYING');
    const verified = await context.step(
      row,
      row.targetNodeId,
      `verify:${archive.scope}`,
      { action: 'verify', scope: archive.scope, backup: archive.backup },
    );
    if (verified.verified !== true)
      transferError('TRANSFER_VERIFICATION_FAILED');
    const restored = await context.step(
      row,
      row.targetNodeId,
      `restore:${archive.scope}`,
      { action: 'restore', scope: archive.scope, backup: archive.backup },
    );
    if (restored.restored !== true)
      transferError('TRANSFER_VERIFICATION_FAILED');
    before += Number(archive.backup.bytes);
  }
}
