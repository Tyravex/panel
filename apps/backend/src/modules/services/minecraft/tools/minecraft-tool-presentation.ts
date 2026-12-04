/** The agent journal is private recovery data, not a public diagnostics payload. */
export function presentMinecraftDiagnostics(
  value: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of [
    'running',
    'controlsEnabled',
    'controlsConnected',
    'portValid',
    'eulaAccepted',
    'recoveryRequired',
  ])
    if (typeof value[key] === 'boolean') result[key] = value[key];
  for (const key of ['world', 'measuredAt'])
    if (typeof value[key] === 'string') result[key] = value[key];
  const last = value.lastOperation;
  if (last && typeof last === 'object' && !Array.isArray(last)) {
    const journal = last as Record<string, unknown>;
    const operation: Record<string, string> = {};
    for (const key of ['id', 'operation', 'status', 'backupId'])
      if (typeof journal[key] === 'string') operation[key] = journal[key];
    result.lastOperation = operation;
  }
  return result;
}
