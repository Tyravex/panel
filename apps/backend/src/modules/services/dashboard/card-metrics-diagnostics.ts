import { performance } from 'node:perf_hooks';
import type { WorkspaceTimingObserver } from '../workspace/workspace-timing';

/** Counts and durations only; agent payloads and service configuration never enter logs. */
export class CardMetricsDiagnostics {
  private readonly started = performance.now();
  databaseMs = 0;
  queueMaxMs = 0;
  private resourceQueueMaxMs = 0;
  private optionalQueueMaxMs = 0;
  agentRoundTripMaxMs = 0;
  cacheHits = 0;
  staleHits = 0;
  workspaceReads = 0;
  deadlines = 0;
  private readonly reads = {
    resources: 0,
    minecraftStatus: 0,
    minecraftIcon: 0,
  };
  private readonly agentReads = {
    resources: 0,
    minecraftStatus: 0,
    minecraftIcon: 0,
  };
  observeQueue(optional: boolean, durationMs: number) {
    this.queueMaxMs = Math.max(this.queueMaxMs, durationMs);
    if (optional)
      this.optionalQueueMaxMs = Math.max(this.optionalQueueMaxMs, durationMs);
    else
      this.resourceQueueMaxMs = Math.max(this.resourceQueueMaxMs, durationMs);
  }
  /** Optional presentation timings must not be mistaken for telemetry's critical path. */
  observerFor(
    read: keyof CardMetricsDiagnostics['reads'],
  ): WorkspaceTimingObserver {
    return (stage, durationMs) => {
      this.observe(stage, durationMs);
      if (stage === 'agentRoundTrip')
        this.agentReads[read] = Math.max(this.agentReads[read], durationMs);
    };
  }
  measure<T>(
    read: keyof CardMetricsDiagnostics['reads'],
    work: Promise<T>,
  ): Promise<T> {
    const started = performance.now();
    return work.finally(() => {
      this.reads[read] = Math.max(
        this.reads[read],
        performance.now() - started,
      );
    });
  }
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
      resourceQueueMaxMs: Math.round(this.resourceQueueMaxMs),
      optionalQueueMaxMs: Math.round(this.optionalQueueMaxMs),
      agentRoundTripMaxMs: Math.round(this.agentRoundTripMaxMs),
      resourcesAgentMaxMs: Math.round(this.agentReads.resources),
      minecraftStatusAgentMaxMs: Math.round(this.agentReads.minecraftStatus),
      minecraftIconAgentMaxMs: Math.round(this.agentReads.minecraftIcon),
      cacheHits: this.cacheHits,
      staleHits: this.staleHits,
      workspaceReads: this.workspaceReads,
      deadlines: this.deadlines,
      resourcesMaxMs: Math.round(this.reads.resources),
      minecraftStatusMaxMs: Math.round(this.reads.minecraftStatus),
      minecraftIconMaxMs: Math.round(this.reads.minecraftIcon),
    };
  }
}
