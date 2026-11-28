import type { HttpRequestContext } from '@/infrastructure/observability/http-request-context';
import type { WorkspaceTimingObserver } from './workspace-timing';

/** Only fixed operation names and measured durations enter performance logs. */
export function workspaceHttpTiming(
  request: HttpRequestContext,
  operation: string,
  serviceId: string,
) {
  const timing = { operation, serviceId, databaseMs: 0, agentRoundTripMs: 0 };
  request.workspaceTiming = timing;
  const observe: WorkspaceTimingObserver = (stage, ms) => {
    timing[stage === 'database' ? 'databaseMs' : 'agentRoundTripMs'] +=
      Math.max(0, ms);
  };
  return {
    observe,
    finish(value: Record<string, unknown>) {
      const diagnostics = value.diagnostics;
      if (diagnostics && typeof diagnostics === 'object') {
        if ('cached' in diagnostics && diagnostics.cached === true)
          Object.assign(timing, { cached: true });
        for (const key of ['dockerMs', 'agentExecutionMs'] as const) {
          const ms = (diagnostics as Record<string, unknown>)[key];
          if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0)
            Object.assign(timing, { [key]: ms });
        }
      }
      return value;
    },
  };
}
