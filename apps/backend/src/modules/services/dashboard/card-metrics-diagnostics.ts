import { performance } from 'node:perf_hooks';
import type { WorkspaceTimingObserver } from '../workspace/workspace-timing';

/** Counts and durations only; agent payloads and service configuration never enter logs. */
export class CardMetricsDiagnostics {
  private readonly started = performance.now();
  databaseMs = 0;
  queueMaxMs = 0;
  agentRoundTripMaxMs = 0;
  cacheHits = 0;
  staleHits = 0;
  workspaceReads = 0;
  deadlines = 0;
  readonly observe: WorkspaceTimingObserver = (stage, durationMs) => {
    if (stage === 'database') this.databaseMs += durationMs;
    else
      this.agentRoundTripMaxMs = Math.max(this.agentRoundTripMaxMs, durationMs);
  };
  get durationMs() {
    return performance.now() - this.started;
  }
  snapshot() {
    return {
      durationMs: Math.round(this.durationMs),
      databaseTotalMs: Math.round(this.databaseMs),
      queueMaxMs: Math.round(this.queueMaxMs),
      agentRoundTripMaxMs: Math.round(this.agentRoundTripMaxMs),
      cacheHits: this.cacheHits,
      staleHits: this.staleHits,
      workspaceReads: this.workspaceReads,
      deadlines: this.deadlines,
    };
  }
}
