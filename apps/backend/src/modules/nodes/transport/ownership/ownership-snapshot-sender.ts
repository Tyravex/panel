import { WebSocket } from 'ws';
import { performance } from 'node:perf_hooks';
import {
  operationalError,
  operationalId,
} from '@/infrastructure/observability/operational-error';
import type { OwnershipReadContext } from './ownership-read-coordinator';

import { AgentSessionRegistry } from '../sessions/agent-session-registry';
import type { AgentSession } from '../sessions/agent-session.types';
import { OWNERSHIP_BUILD_TIMEOUT_MS } from '../websocket/agent-websocket.constants';
import { OwnershipSessionController } from './ownership-session.controller';
import type {
  OwnershipSnapshot,
  ProtocolEnvelope,
} from '../../protocol/ownership-contract';

export class OwnershipSnapshotSender {
  private readonly published = new WeakMap<
    AgentSession,
    { expiresAt: number; serviceIds: ReadonlySet<string> }
  >();

  constructor(
    private readonly sessions: AgentSessionRegistry,
    private readonly ownershipSessions: OwnershipSessionController,
    private readonly isClosed: () => boolean,
  ) {}

  /** Publication on this exact socket must precede any irreversible command claim. */
  hasPublishedService(session: AgentSession, serviceId: string): boolean {
    const snapshot = this.published.get(session);
    return (
      !this.isClosed() &&
      this.sessions.isCurrent(session) &&
      this.ownershipSessions.isActive(session) &&
      session.ready &&
      session.socket.readyState === WebSocket.OPEN &&
      !!snapshot &&
      snapshot.expiresAt > Date.now() &&
      snapshot.serviceIds.has(serviceId)
    );
  }

  refreshOwnershipSnapshots(): void {
    if (this.isClosed()) {
      return;
    }

    for (const session of this.sessions.values()) {
      if (
        !session.ready ||
        session.socket.readyState !== WebSocket.OPEN ||
        !this.ownershipSessions.isActive(session)
      ) {
        continue;
      }

      void this.sendInitialOwnershipSnapshot(session);
    }
  }

  async sendInitialOwnershipSnapshot(session: AgentSession): Promise<void> {
    if (session.ownershipRefreshPending) {
      return;
    }

    session.ownershipRefreshPending = true;
    const started = performance.now();
    const utilization = performance.eventLoopUtilization();
    const cancellation = new AbortController();
    let phase = 'initial';
    let phaseStarted = started;
    let waitingMs = 0;
    let databaseMs = 0;
    let databasePending = false;
    let timedOut = false;
    const context: OwnershipReadContext = {
      signal: cancellation.signal,
      isCurrent: () =>
        !this.isClosed() &&
        this.sessions.isCurrent(session) &&
        this.ownershipSessions.isActive(session),
      stage: (value) => {
        phase = value;
        phaseStarted = performance.now();
        if (value === 'database') databasePending = true;
      },
      observe: (stage, duration) => {
        if (stage === 'waiting') waitingMs = duration;
        else {
          databaseMs = duration;
          databasePending = false;
        }
      },
    };

    try {
      let timeout: NodeJS.Timeout | undefined;

      // Promise.race does not cancel Prisma. A late result must
      // never escape the session fence or be sent after the deadline.
      const deadline = new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => {
          timedOut = true;
          cancellation.abort();
          reject(new Error('Ownership snapshot build timed out'));
        }, OWNERSHIP_BUILD_TIMEOUT_MS);

        timeout.unref();
      });
      const build = this.ownershipSessions.build(session, context);

      let message: string | null;

      try {
        message = await Promise.race([build, deadline]);
      } finally {
        if (timeout) {
          clearTimeout(timeout);
        }
      }

      if (message === null) {
        return;
      }

      // No await between the session fence and the socket send.
      if (
        this.isClosed() ||
        !this.sessions.isCurrent(session) ||
        !this.ownershipSessions.isActive(session) ||
        !session.ready ||
        session.socket.readyState !== WebSocket.OPEN
      ) {
        return;
      }

      session.socket.send(message);
      // The builder validates this envelope. Track only assignments actually queued on
      // the current ordered WebSocket, never an in-flight database read or old session.
      const { payload } = JSON.parse(
        message,
      ) as ProtocolEnvelope<OwnershipSnapshot>;
      if (payload?.assignments) {
        this.published.set(session, {
          expiresAt: Date.now() + payload.ttl_seconds * 1000,
          serviceIds: new Set(
            payload.assignments
              .filter((item) => item.enabled && item.node_id === session.nodeId)
              .map((item) => item.service_id),
          ),
        });
      }
    } catch (error: unknown) {
      // An old session must not close a replacement connection.
      if (
        this.isClosed() ||
        !this.sessions.isCurrent(session) ||
        !this.ownershipSessions.isActive(session)
      ) {
        return;
      }

      console.error('Failed to prepare ownership snapshot', {
        event: 'ownership_snapshot_failed',
        nodeId: operationalId(session.nodeId),
        timeoutMs: OWNERSHIP_BUILD_TIMEOUT_MS,
        durationMs: Math.round(performance.now() - started),
        phase,
        waitingMs: Math.round(
          phase === 'waiting' ? performance.now() - phaseStarted : waitingMs,
        ),
        databaseMs: Math.round(
          databasePending ? performance.now() - phaseStarted : databaseMs,
        ),
        databasePending,
        deadlineOverrunMs: timedOut
          ? Math.max(
              0,
              Math.round(
                performance.now() - started - OWNERSHIP_BUILD_TIMEOUT_MS,
              ),
            )
          : 0,
        eventLoopUtilization: Number(
          performance.eventLoopUtilization(utilization).utilization.toFixed(3),
        ),
        ...operationalError(error),
        ...(timedOut ? { errorCode: 'OWNERSHIP_BUILD_TIMEOUT' } : {}),
      });

      // Never substitute a database failure with empty rights.
      if (session.socket.readyState === WebSocket.OPEN) {
        session.socket.close(1011, 'Ownership unavailable');
      }
    } finally {
      cancellation.abort();
      session.ownershipRefreshPending = false;
    }
  }
}
