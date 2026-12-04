/** Legacy runtime.status combines several modules; only explicitly granted data leaves the broker. */
export function projectRuntimeResponse(
  operation: string,
  value: Record<string, unknown>,
  permissions: readonly string[],
): Record<string, unknown> {
  if (
    ![
      'runtime.status',
      'runtime.metrics',
      'runtime.logs',
      'runtime.preflight',
      'runtime.network',
    ].includes(operation)
  )
    return value;

  const can = (key: string) => permissions.includes(key);
  const result: Record<string, unknown> = {};
  const copy = (...keys: string[]) => {
    for (const key of keys)
      if (Object.prototype.hasOwnProperty.call(value, key))
        result[key] = value[key];
  };
  if (['runtime.status', 'runtime.metrics'].includes(operation)) {
    copy('running', 'measuredAt');
    if (can('service:resources:view'))
      copy(
        'memoryBytes',
        'cpuPercent',
        'diskBytes',
        'metricsFresh',
        'sampledAt',
        'startedAt',
      );
  }
  if (
    ['runtime.status', 'runtime.logs'].includes(operation) &&
    can('service:console:view')
  )
    copy('logs');
  if (
    ['runtime.status', 'runtime.preflight'].includes(operation) &&
    can('service:settings:view')
  )
    copy('startBlockers', 'checkedAt', 'running');
  if (
    ['runtime.status', 'runtime.metrics', 'runtime.network'].includes(
      operation,
    ) &&
    can('service:network:view')
  )
    copy('publishedPorts', 'portsVerified');
  // Keep only performance metadata; arbitrary nested agent payloads are not public.
  if (value.diagnostics && typeof value.diagnostics === 'object') {
    const source = value.diagnostics as Record<string, unknown>;
    const diagnostics: Record<string, unknown> = {};
    for (const key of ['dockerMs', 'agentExecutionMs'])
      if (typeof source[key] === 'number' && Number.isFinite(source[key]))
        diagnostics[key] = source[key];
    if (source.cached === true) diagnostics.cached = true;
    if (Object.keys(diagnostics).length) result.diagnostics = diagnostics;
  }
  return result;
}
