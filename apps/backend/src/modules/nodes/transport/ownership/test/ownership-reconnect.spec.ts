import { WebSocket } from 'ws';
import type { NodesService } from '../../../nodes.service';
import { AgentSessionRegistry } from '../../sessions/agent-session-registry';
import type { AgentSession } from '../../sessions/agent-session.types';
import { OWNERSHIP_BUILD_TIMEOUT_MS } from '../../websocket/agent-websocket.constants';
import { OwnershipSessionController } from '../ownership-session.controller';
import { OwnershipSnapshotBuilder } from '../ownership-snapshot.builder';
import { OwnershipSnapshotSender } from '../ownership-snapshot-sender';

it('waits out a timed-out database read and sends only fresh assignments to the replacement connection', async () => {
  jest.useFakeTimers();
  const errorLog = jest
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  try {
    let finishOld!: (assignments: string[]) => void;
    const findAssignedServiceIds = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<string[]>((resolve) => {
            finishOld = resolve;
          }),
      )
      .mockResolvedValueOnce(['fresh-service']);
    const ownership = new OwnershipSessionController(
      new OwnershipSnapshotBuilder({
        findAssignedServiceIds,
      } as unknown as NodesService),
    );
    const registry = new AgentSessionRegistry();
    const sender = new OwnershipSnapshotSender(
      registry,
      ownership,
      () => false,
    );
    const oldSend = jest.fn<void, [string]>(),
      oldClose = jest.fn(),
      currentSend = jest.fn<void, [string]>(),
      currentClose = jest.fn();
    const makeSession = (
      sessionId: string,
      send: typeof oldSend,
      close: typeof oldClose,
    ) =>
      ({
        sessionId,
        nodeId: 'node-1',
        ready: true,
        ownershipRefreshPending: false,
        socket: { readyState: WebSocket.OPEN, send, close },
      }) as unknown as AgentSession;
    const old = makeSession('a'.repeat(32), oldSend, oldClose);
    registry.set(old);
    ownership.activate(old);
    const initial = sender.sendInitialOwnershipSnapshot(old);
    await jest.advanceTimersByTimeAsync(OWNERSHIP_BUILD_TIMEOUT_MS);
    await initial;
    expect(oldClose).toHaveBeenCalledWith(1011, 'Ownership unavailable');
    expect(errorLog).toHaveBeenCalledWith(
      'Failed to prepare ownership snapshot',
      expect.objectContaining({
        phase: 'database',
        databasePending: true,
        errorCode: 'OWNERSHIP_BUILD_TIMEOUT',
      }),
    );
    const current = makeSession('b'.repeat(32), currentSend, currentClose);
    registry.set(current);
    ownership.activate(current);
    ownership.revoke(old);
    const reconnected = sender.sendInitialOwnershipSnapshot(current);
    expect(findAssignedServiceIds).toHaveBeenCalledTimes(1);
    finishOld(['stale-service']);
    await reconnected;
    expect(findAssignedServiceIds).toHaveBeenCalledTimes(2);
    expect(oldSend).not.toHaveBeenCalled();
    expect(currentClose).not.toHaveBeenCalled();
    expect(currentSend).toHaveBeenCalledTimes(1);
    const message = JSON.parse(String(currentSend.mock.calls[0][0])) as {
      payload: {
        session_id: string;
        ttl_seconds: number;
        revision: number;
        assignments: { service_id: string }[];
      };
    };
    expect(message.payload).toMatchObject({
      session_id: current.sessionId,
      ttl_seconds: 60,
      revision: 1,
    });
    expect(message.payload.assignments.map((row) => row.service_id)).toEqual([
      'fresh-service',
    ]);
  } finally {
    errorLog.mockRestore();
    jest.useRealTimers();
  }
});
