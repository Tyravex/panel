import type { AgentSession } from './agent-session.types';

export class AgentSessionRegistry {
    private readonly sessions = new Map<string, AgentSession>();

    get(nodeId: string): AgentSession | undefined {
        return this.sessions.get(nodeId);
    }

    set(session: AgentSession): void {
        this.sessions.set(session.nodeId, session);
    }

    // Session identity distinguishes a reconnected socket from a stale socket for the same node.
    isCurrent(session: AgentSession): boolean {
        return this.sessions.get(session.nodeId) === session;
    }

    // A delayed close event from the old socket must not remove its replacement.
    deleteIfCurrent(session: AgentSession): boolean {
        if (!this.isCurrent(session)) {
            return false;
        }

        return this.sessions.delete(session.nodeId);
    }

    values(): IterableIterator<AgentSession> {
        return this.sessions.values();
    }

    clear(): void {
        this.sessions.clear();
    }
}