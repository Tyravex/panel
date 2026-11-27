export type WorkspaceTimingStage = 'database' | 'agentRoundTrip';
export type WorkspaceTimingObserver = (
  stage: WorkspaceTimingStage,
  durationMs: number,
) => void;
