import { randomUUID } from 'node:crypto';
import type { ServiceTransfer } from '@prisma/client';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { transferError } from './transfer-contract';

/** A connected socket alone does not prove that the agent accepted its refreshed ownership snapshot. */
export async function awaitTransferOwnership(
  row: ServiceTransfer,
  agent: AgentWebSocketLifecycle,
  current: () => Promise<unknown>,
  step: (name: string) => Promise<Record<string, unknown>>,
) {
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    await current();
    if (
      agent.isNodeConnected(row.targetNodeId) &&
      agent.isNodeConnected(row.sourceNodeId)
    ) {
      try {
        const checked = await step(`target-ownership:${randomUUID()}`);
        if (checked.authorized !== true)
          transferError('TRANSFER_BINDING_INVALID');
        return checked.activated === true;
      } catch (error) {
        if (
          !(error instanceof Error) ||
          ![
            'WORKSPACE_OPERATION_FAILED',
            'TRANSFER_AGENT_UNAVAILABLE',
            'TRANSFER_OUTCOME_UNKNOWN',
            'TRANSFER_AGENT_BUSY',
          ].includes(error.message)
        )
          throw error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  transferError('TRANSFER_AGENT_UNAVAILABLE');
}
