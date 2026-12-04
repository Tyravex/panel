/** Timestamped samples are optional: unavailable telemetry must not become zero. */
export interface ServiceRuntimeSnapshot {
  startedAt?: string;
  running: boolean;
  measuredAt: string;
  sampledAt?: string;
  metricsFresh?: boolean;
  memoryBytes?: number;
  cpuPercent?: number;
  diskBytes?: number;
  logs?: string;
  startBlockers?: string[];
  diagnostics?: { dockerMs: number };
}

export interface ServiceRuntimeLogs {
  logs: string;
}
