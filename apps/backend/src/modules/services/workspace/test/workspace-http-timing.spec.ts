import { workspaceHttpTiming } from '../workspace-http-timing';
import type { HttpRequestContext } from '@/infrastructure/observability/http-request-context';

describe('Workspace performance log privacy', () => {
  it('aggregates measured stages and never copies logs, arguments or diagnostics text', () => {
    const request: HttpRequestContext = {};
    const timing = workspaceHttpTiming(request, 'runtime.metrics', 'service-1');
    timing.observe('database', 2);
    timing.observe('database', 3);
    timing.observe('agentRoundTrip', 100);
    timing.finish({
      logs: 'private-token',
      diagnostics: { dockerMs: 80, agentExecutionMs: 90, token: 'secret' },
    });
    expect(request.workspaceTiming).toEqual({
      operation: 'runtime.metrics',
      serviceId: 'service-1',
      databaseMs: 5,
      agentRoundTripMs: 100,
      dockerMs: 80,
      agentExecutionMs: 90,
    });
    expect(JSON.stringify(request)).not.toMatch(/secret|private-token/);
    timing.finish({
      diagnostics: { dockerMs: Infinity, agentExecutionMs: -1 },
    });
    expect(request.workspaceTiming?.dockerMs).toBe(80);
  });
});
