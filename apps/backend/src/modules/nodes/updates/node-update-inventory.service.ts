import { BadRequestException, Injectable } from '@nestjs/common';
import type { AgentUpdateChannel, AgentUpdateInventory } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '../transport/websocket/agent-websocket.lifecycle';
import {
  NodeUpdatesService,
  agentUpdateView,
  isAgentUpdateWorkerOnline,
} from './node-updates.service';
import { newerAgent } from './agent-releases';

@Injectable()
export class NodeUpdateInventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly updates: NodeUpdatesService,
    private readonly transport: AgentWebSocketLifecycle,
  ) {}

  async list(
    pageInput: unknown = '1',
    searchInput: unknown = '',
  ): Promise<AgentUpdateInventory> {
    if (
      typeof pageInput !== 'string' ||
      !/^[1-9][0-9]{0,5}$/.test(pageInput) ||
      typeof searchInput !== 'string' ||
      searchInput.length > 120
    )
      throw new BadRequestException('AGENT_UPDATE_INVALID_SETTINGS');
    const page = Number(pageInput),
      pageSize = 25,
      search = searchInput.trim();
    const where = search
      ? { name: { contains: search, mode: 'insensitive' as const } }
      : {};
    // Select public inventory fields only; node tokens and full histories never leave this query.
    const [nodes, total] = await this.prisma.$transaction([
      this.prisma.node.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          agentUpdateState: {
            select: {
              currentVersion: true,
              workerSeenAt: true,
              channel: true,
              automaticChecks: true,
            },
          },
          agentUpdateOperations: { take: 1, orderBy: { createdAt: 'desc' } },
        },
      }),
      this.prisma.node.count({ where }),
    ]);
    const automatic = nodes.some(
      (node) => node.agentUpdateState?.automaticChecks !== false,
    );
    // Both channels share the existing release cache, not one GitHub request per row.
    const [stable, testing] = await Promise.all(
      (['stable', 'testing'] as const).map(async (channel) =>
        automatic
          ? await this.updates.releases.get(channel)
          : this.updates.releases.peek(channel),
      ),
    );
    return {
      page,
      pageSize,
      total,
      releaseError: !!(stable.error || testing.error),
      items: nodes.map((node) => {
        const state = node.agentUpdateState;
        const channel = (state?.channel ?? 'stable') as AgentUpdateChannel;
        const release = channel === 'testing' ? testing : stable;
        const currentVersion =
          this.transport.getNodeAgentVersion(node.id) ??
          state?.currentVersion ??
          null;
        const latestOperation = node.agentUpdateOperations[0];
        const operation = latestOperation
          ? agentUpdateView(latestOperation)
          : null;
        // A missing receipt is uncertainty even before the full detail screen reconciles it.
        if (
          operation?.status === 'RUNNING' &&
          Date.now() - latestOperation.updatedAt.getTime() > 180000
        ) {
          operation.status = 'UNKNOWN';
          operation.errorCode = 'WORKER_DISCONNECTED';
        }
        return {
          id: node.id,
          name: node.name,
          channel,
          currentVersion,
          latestVersion: release.latest?.version ?? null,
          connected: this.transport.isNodeConnected(node.id),
          workerConnected: isAgentUpdateWorkerOnline(state?.workerSeenAt),
          updateAvailable: !!(
            currentVersion &&
            release.latest &&
            newerAgent(release.latest.version, currentVersion)
          ),
          operation,
        };
      }),
    };
  }
}
