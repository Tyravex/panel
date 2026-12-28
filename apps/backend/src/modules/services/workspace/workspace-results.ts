import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import { projectSoftwareResult } from '../software/operations/software-binding';
import { decodeWorkspaceArguments } from './workspace-arguments';
import type { WorkspaceBrokerContext } from './workspace-broker.types';
import { isWorkspaceRead } from './workspace-contract';

/** Handles authenticated agent results using the shared operation journal and broker state. */
export async function deliverWorkspaceOperation(
  context: WorkspaceBrokerContext,
  nodeId: string,
  token: string,
  sessionId: string,
  id: string,
) {
  const row = await context.authorize(nodeId, token, sessionId, id);
  const claimed = await context.prisma.$transaction(async (tx) => {
    if (row.delegatedAccess)
      await context.plugins.lockWorkspace(tx, row.delegatedAccess);
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
    const current = await tx.service.findUnique({
      where: { id: row.serviceId },
    });
    if (
      !current ||
      current.nodeId !== nodeId ||
      !context.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Workspace ownership changed');
    if (!row.delegatedAccess)
      await context.authorizeMember(tx, row, current.userId);
    else if (current.userId !== row.delegatedAccess.ownerId)
      throw new ForbiddenException('Workspace ownership changed');
    if (row.delegatedAccess) {
      const args = decodeWorkspaceArguments(
        decryptServiceEnvironment(
          `workspace:${row.serviceId}`,
          row.requestEncrypted,
        ).payload,
      );
      await context.plugins.authorizeWorkspace(
        tx,
        row.actorId,
        row.serviceId,
        row.operation,
        args,
        row.delegatedAccess,
        false,
      );
    }
    return tx.serviceWorkspaceOperation.updateMany({
      where: { id, status: 'SENT' },
      data: { status: 'EXECUTING' },
    });
  });
  if (claimed.count !== 1)
    throw new ForbiddenException('Workspace request was already claimed');
  return {
    requestId: id,
    serviceId: row.serviceId,
    nodeId,
    operation: row.operation,
    args: decodeWorkspaceArguments(
      decryptServiceEnvironment(
        `workspace:${row.serviceId}`,
        row.requestEncrypted,
      ).payload,
    ),
  };
}

/** Handles authenticated agent results using the shared operation journal and broker state. */
export async function recordWorkspaceProgress(
  context: WorkspaceBrokerContext,
  nodeId: string,
  token: string,
  sessionId: string,
  id: string,
  result: Record<string, unknown>,
) {
  const row = await context.authorize(nodeId, token, sessionId, id);
  const data = result.data as Record<string, unknown> | undefined;
  if (
    row.operation !== 'software.apply' ||
    row.status !== 'EXECUTING' ||
    !data ||
    typeof data.phase !== 'string' ||
    ![
      'STOPPING',
      'BACKUP',
      'DOWNLOAD',
      'INSTALL',
      'VERIFY',
      'STARTING',
      'RESTORING',
    ].includes(data.phase) ||
    !Number.isInteger(data.progress) ||
    Number(data.progress) < 5 ||
    Number(data.progress) > 95
  )
    throw new BadRequestException('Invalid software progress');
  await context.prisma.serviceSoftwareOperation.updateMany({
    where: {
      workspaceRequestId: id,
      serviceId: row.serviceId,
      status: 'EXECUTING',
      progress: { lte: Number(data.progress) },
    },
    data: { phase: data.phase, progress: Number(data.progress) },
  });
  return { ok: true };
}

/** Handles authenticated agent results using the shared operation journal and broker state. */
export async function completeWorkspaceOperation(
  context: WorkspaceBrokerContext,
  nodeId: string,
  token: string,
  sessionId: string,
  id: string,
  result: Record<string, unknown>,
) {
  const row = await context.authorize(nodeId, token, sessionId, id);
  const encoded = JSON.stringify(result);
  const hash = createHash('sha256').update(encoded).digest('hex');
  if (row.status === 'COMPLETED' || row.status === 'FAILED') {
    if (row.resultHash !== hash)
      throw new ForbiddenException('Result mismatch');
    return { ok: true };
  }
  const busy =
    row.status === 'SENT' &&
    result.ok === false &&
    result.error === 'WORKSPACE_BUSY';
  if (!busy && !['EXECUTING', 'UNKNOWN'].includes(row.status))
    throw new ForbiddenException('Workspace request not executing');
  const success = result.ok === true;
  const updated = await context.prisma.$transaction(async (tx) => {
    if (row.delegatedAccess?.auditVersion === 2)
      await context.plugins.lockWorkspace(tx, row.delegatedAccess, true);
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
    const current = await tx.service.findUnique({
      where: { id: row.serviceId },
    });
    if (
      !current ||
      current.nodeId !== nodeId ||
      !context.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Workspace ownership changed');
    if (!row.delegatedAccess)
      await context.authorizeMember(tx, row, current.userId);
    else {
      if (current.userId !== row.delegatedAccess.ownerId)
        throw new ForbiddenException('Workspace ownership changed');
      await context.plugins.authorizeWorkspace(
        tx,
        row.actorId,
        row.serviceId,
        row.operation,
        decodeWorkspaceArguments(
          decryptServiceEnvironment(
            `workspace:${row.serviceId}`,
            row.requestEncrypted,
          ).payload,
        ),
        row.delegatedAccess,
        false,
      );
    }
    const changed = await tx.serviceWorkspaceOperation.updateMany({
      where: {
        id,
        status: { in: busy ? ['SENT'] : ['EXECUTING', 'UNKNOWN'] },
      },
      data: {
        status: success
          ? 'COMPLETED'
          : row.operation.startsWith('minecraft.') &&
              result.error === 'MC_OUTCOME_UNKNOWN'
            ? 'UNKNOWN'
            : 'FAILED',
        resultHash: hash,
        resultEncrypted: isWorkspaceRead(row.operation)
          ? null
          : encryptServiceEnvironment(`workspace:${row.serviceId}`, {
              payload: encoded,
            }),
        requestEncrypted: encryptServiceEnvironment(
          `workspace:${row.serviceId}`,
          {
            payload: JSON.stringify({
              redacted: true,
              operation: row.operation,
            }),
            ...(decryptServiceEnvironment(
              `workspace:${row.serviceId}`,
              row.requestEncrypted,
            ).access
              ? {
                  access: decryptServiceEnvironment(
                    `workspace:${row.serviceId}`,
                    row.requestEncrypted,
                  ).access,
                }
              : {}),
            ...(row.delegatedAccess
              ? { extension: JSON.stringify(row.delegatedAccess) }
              : {}),
          },
        ),
        finishedAt: new Date(),
      },
    });
    if (changed.count && row.delegatedAccess?.auditVersion === 2)
      await context.plugins.finishWorkspace(
        tx,
        row.delegatedAccess,
        id,
        success ? 'SUCCEEDED' : 'FAILED',
        result.error,
      );
    if (changed.count && row.operation === 'software.apply')
      await projectSoftwareResult(tx, id, row.serviceId, result);
    return changed;
  });
  if (updated.count !== 1)
    throw new ConflictException('Workspace result changed');
  if (!isWorkspaceRead(row.operation)) context.invalidate(row.serviceId);
  const pending = context.waiting.get(id);
  if (pending) {
    clearTimeout(pending.timer);
    context.waiting.delete(id);
    if (success)
      pending.resolve((result.data ?? {}) as Record<string, unknown>);
    else
      pending.reject(
        new ConflictException(
          typeof result.error === 'string' &&
            /^[A-Z_]{1,64}$/.test(result.error)
            ? result.error
            : 'WORKSPACE_OPERATION_FAILED',
        ),
      );
  }
  return { ok: true };
}
