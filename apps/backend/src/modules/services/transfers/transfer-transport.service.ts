import {
  ForbiddenException,
  Injectable,
  ConflictException,
} from '@nestjs/common';
import { randomUUID, createHash } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import {
  encryptServiceEnvironment,
  decryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import { transferError, transferObject } from './transfer-contract';

@Injectable()
export class TransferTransportService {
  constructor(
    private readonly db: PrismaService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  private decode(
    serviceId: string,
    value: string | null,
  ): Record<string, unknown> {
    const data: unknown = JSON.parse(
      decryptServiceEnvironment(`transfer:${serviceId}`, value).payload,
    );
    if (!transferObject(data)) transferError('TRANSFER_RESULT_INVALID');
    return data;
  }
  private encode(serviceId: string, value: unknown) {
    return encryptServiceEnvironment(`transfer:${serviceId}`, {
      payload: JSON.stringify(value),
    });
  }
  async execute(
    transferId: string,
    nodeId: string,
    step: string,
    input: Record<string, unknown>,
    recovery = false,
  ): Promise<Record<string, unknown>> {
    const action = input.action;
    if (
      typeof action !== 'string' ||
      ![
        'inspect',
        'probe',
        'prepare',
        'freeze',
        'export',
        'read',
        'write',
        'verify',
        'restore',
        'adopt',
        'activate',
        'authorize',
        'release',
        'abort',
        'cleanup',
        'receipt',
      ].includes(action)
    )
      transferError('TRANSFER_INVALID_REQUEST');
    const parent = await this.db.serviceTransfer.findUniqueOrThrow({
      where: { id: transferId },
    });
    if (
      !['PREPARED', 'RUNNING'].includes(parent.status) ||
      ![parent.sourceNodeId, parent.targetNodeId].includes(nodeId)
    )
      transferError('TRANSFER_STATE_CHANGED');
    if (
      parent.status === 'PREPARED' &&
      !['inspect', 'probe'].includes(String(input.action))
    )
      transferError('TRANSFER_STATE_CHANGED');
    await assertDeferredServiceActor(this.db, parent.actorId, [
      'service:read:any',
      'service:migrate:any',
    ]);
    const sessionId = this.agent.getNodeSessionId(nodeId);
    if (
      !sessionId ||
      !this.agent.getNodeCapabilities(nodeId).includes('service.transfer.v1')
    )
      transferError('TRANSFER_AGENT_UNAVAILABLE');
    let command = await this.db.serviceTransferCommand.findUnique({
      where: { transferId_step: { transferId, step } },
    });
    if (command?.status === 'COMPLETED') {
      const payload = this.decode(parent.serviceId, command.resultEncrypted);
      if (payload.ok !== true || !transferObject(payload.data))
        transferError('TRANSFER_RESULT_INVALID');
      return payload.data;
    }
    if (command && !recovery)
      transferError(
        command.status === 'FAILED'
          ? 'TRANSFER_STEP_FAILED'
          : 'TRANSFER_OUTCOME_UNKNOWN',
      );
    if (command) {
      // Reconcile against the agent's durable receipt before explicitly retransmitting an uncertain step.
      const observed = await this.execute(
        transferId,
        nodeId,
        `receipt:${command.id}:${randomUUID()}`,
        { action: 'receipt', commandId: command.id },
        false,
      );
      if (observed.found === true) {
        const result = observed.result;
        if (!transferObject(result)) transferError('TRANSFER_RESULT_INVALID');
        await this.storeResult(command.id, parent.serviceId, result);
        if (result.ok === true) {
          if (!transferObject(result.data))
            transferError('TRANSFER_RESULT_INVALID');
          return result.data;
        }
        if (!['abort', 'release', 'cleanup'].includes(String(input.action)))
          transferError(
            typeof result.error === 'string'
              ? result.error
              : 'TRANSFER_STEP_FAILED',
          );
        // Confirmed cleanup failures may be retried explicitly. An uncertain STARTED receipt never reaches here.
        const id = randomUUID();
        command = await this.db.serviceTransferCommand.update({
          where: { id: command.id },
          data: {
            id,
            sessionId,
            status: 'SENT',
            resultEncrypted: null,
            resultHash: null,
            finishedAt: null,
            expiresAt: new Date(Date.now() + 960000),
            requestEncrypted: this.encode(parent.serviceId, {
              requestId: id,
              nodeId,
              serviceId: parent.serviceId,
              operation: `transfer.${action}`,
              args: { transfer: { ...input, id: transferId } },
            }),
          },
        });
      } else if (observed.found === false)
        command = await this.db.serviceTransferCommand.update({
          where: { id: command.id },
          data: {
            sessionId,
            status: 'SENT',
            expiresAt: new Date(Date.now() + 960000),
          },
        });
      else transferError('TRANSFER_OUTCOME_UNKNOWN');
    } else {
      const id = randomUUID();
      command = await this.db.serviceTransferCommand.create({
        data: {
          id,
          transferId,
          step,
          nodeId,
          sessionId,
          requestEncrypted: this.encode(parent.serviceId, {
            requestId: id,
            nodeId,
            serviceId: parent.serviceId,
            operation: `transfer.${action}`,
            args: { transfer: { ...input, id: transferId } },
          }),
          expiresAt: new Date(Date.now() + 960000),
        },
      });
    }
    if (
      !this.agent.sendWorkspaceRequest(
        nodeId,
        sessionId,
        command.id,
        parent.serviceId,
        true,
      )
    )
      transferError('TRANSFER_AGENT_UNAVAILABLE');
    const deadline =
      Date.now() + (input.action === 'authorize' ? 15000 : 920000);
    while (Date.now() < deadline) {
      const result = await this.db.serviceTransferCommand.findUniqueOrThrow({
        where: { id: command.id },
      });
      if (['COMPLETED', 'FAILED'].includes(result.status)) {
        const payload = this.decode(parent.serviceId, result.resultEncrypted);
        if (payload.ok !== true)
          transferError(
            typeof payload.error === 'string'
              ? payload.error
              : 'TRANSFER_STEP_FAILED',
          );
        if (!transferObject(payload.data))
          transferError('TRANSFER_RESULT_INVALID');
        return payload.data;
      }
      if (!this.agent.isCurrentNodeSession(nodeId, sessionId)) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    await this.db.serviceTransferCommand.updateMany({
      where: { id: command.id, status: { in: ['SENT', 'EXECUTING'] } },
      data: { status: 'UNKNOWN' },
    });
    transferError('TRANSFER_OUTCOME_UNKNOWN');
  }
  private async authorize(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
  ) {
    if (
      !token ||
      !(await this.nodes.authenticateNode(nodeId, token)) ||
      !this.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Invalid transfer session');
    const command = await this.db.serviceTransferCommand.findUnique({
      where: { id },
      include: { transfer: { include: { service: true } } },
    });
    if (
      !command ||
      command.nodeId !== nodeId ||
      command.sessionId !== sessionId ||
      command.expiresAt < new Date() ||
      !['PREPARED', 'RUNNING'].includes(command.transfer.status)
    )
      throw new ForbiddenException('Transfer command unavailable');
    const parent = command.transfer;
    if (
      ![parent.sourceNodeId, parent.targetNodeId].includes(nodeId) ||
      ![parent.sourceNodeId, parent.targetNodeId].includes(
        parent.service.nodeId ?? '',
      )
    )
      throw new ForbiddenException('Transfer binding changed');
    await assertDeferredServiceActor(this.db, parent.actorId, [
      'service:read:any',
      'service:migrate:any',
    ]);
    return command;
  }
  async request(nodeId: string, token: string, id: string, sessionId: string) {
    const command = await this.authorize(nodeId, token, sessionId, id);
    const result = await this.db.serviceTransferCommand.updateMany({
      where: { id, status: 'SENT' },
      data: { status: 'EXECUTING' },
    });
    if (!result.count)
      throw new ConflictException('TRANSFER_COMMAND_ALREADY_CLAIMED');
    return this.decode(command.transfer.serviceId, command.requestEncrypted);
  }
  private async storeResult(
    id: string,
    serviceId: string,
    result: Record<string, unknown>,
  ) {
    if (
      Object.keys(result).some(
        (key) => !['ok', 'data', 'error'].includes(key),
      ) ||
      typeof result.ok !== 'boolean' ||
      (result.ok && !transferObject(result.data)) ||
      (!result.ok &&
        (typeof result.error !== 'string' ||
          !/^[A-Z_0-9]{1,95}$/.test(result.error)))
    )
      transferError('TRANSFER_RESULT_INVALID');
    const raw = JSON.stringify(result);
    if (Buffer.byteLength(raw) > 12 * 1024 * 1024)
      transferError('TRANSFER_RESULT_INVALID');
    const hash = createHash('sha256').update(raw).digest('hex');
    const changed = await this.db.serviceTransferCommand.updateMany({
      where: { id, status: { in: ['SENT', 'EXECUTING', 'UNKNOWN'] } },
      data: {
        status: result.ok ? 'COMPLETED' : 'FAILED',
        resultEncrypted: this.encode(serviceId, result),
        resultHash: hash,
        finishedAt: new Date(),
      },
    });
    if (!changed.count) {
      const existing = await this.db.serviceTransferCommand.findUniqueOrThrow({
        where: { id },
      });
      if (existing.resultHash !== hash)
        transferError('TRANSFER_RESULT_CONFLICT');
    }
  }
  async result(
    nodeId: string,
    token: string,
    id: string,
    sessionId: string,
    result: Record<string, unknown>,
  ) {
    const command = await this.authorize(nodeId, token, sessionId, id);
    await this.storeResult(id, command.transfer.serviceId, result);
    return { accepted: true };
  }
}
