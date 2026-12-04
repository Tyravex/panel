import { projectRuntimeResponse } from '../runtime-response.projection';

describe('Runtime response permission projection', () => {
  const raw = {
    running: true,
    measuredAt: '2026-12-03T10:00:00.000Z',
    memoryBytes: 123,
    cpuPercent: 4,
    diskBytes: 456,
    startedAt: '2026-12-03T09:00:00.000Z',
    sampledAt: '2026-12-03T10:00:00.000Z',
    metricsFresh: true,
    logs: 'private console output',
    startBlockers: ['PROJECT_REQUIRED'],
    checkedAt: '2026-12-03T10:00:00.000Z',
    publishedPorts: [{ hostPort: 25565 }],
    portsVerified: true,
    unknown: { token: 'secret' },
    diagnostics: { cached: true, dockerMs: 42, credentials: 'secret' },
  };
  it('reveals only basic process state for service:view, including legacy combined status', () => {
    for (const operation of ['runtime.status', 'runtime.metrics'])
      expect(projectRuntimeResponse(operation, raw, ['service:view'])).toEqual({
        running: true,
        measuredAt: raw.measuredAt,
        diagnostics: { cached: true, dockerMs: 42 },
      });
  });
  it.each([
    ['service:resources:view', 'memoryBytes', 'logs'],
    ['service:network:view', 'publishedPorts', 'memoryBytes'],
    ['service:console:view', 'logs', 'publishedPorts'],
    ['service:settings:view', 'startBlockers', 'diskBytes'],
  ])(
    'keeps %s independent from other modules',
    (permission, allowed, denied) => {
      const result = projectRuntimeResponse('runtime.status', raw, [
        'service:view',
        permission,
      ]);
      expect(result).toHaveProperty(allowed);
      expect(result).not.toHaveProperty(denied);
      expect(JSON.stringify(result)).not.toContain('secret');
    },
  );
  it('does not expose unrelated data through fallback reads, even with multiple grants', () => {
    const permissions = [
      'service:resources:view',
      'service:network:view',
      'service:console:view',
      'service:settings:view',
    ];
    expect(projectRuntimeResponse('runtime.logs', raw, permissions)).toEqual({
      logs: raw.logs,
      diagnostics: { cached: true, dockerMs: 42 },
    });
    expect(projectRuntimeResponse('runtime.network', raw, permissions)).toEqual(
      {
        publishedPorts: raw.publishedPorts,
        portsVerified: true,
        diagnostics: { cached: true, dockerMs: 42 },
      },
    );
    expect(
      projectRuntimeResponse('runtime.preflight', raw, permissions),
    ).not.toHaveProperty('logs');
  });
});
