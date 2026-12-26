import {
  PANEL_UPDATE_STAGES,
  readPanelUpdatePluginConflicts,
  type PanelUpdateEvent,
  type PanelUpdateProgress,
} from '@shared/types';

const phases = new Set([
  'QUEUED',
  'DISPATCHING',
  'VERIFYING',
  'DOWNLOADING',
  'PREPARING',
  'PLANNED',
  'DOWNLOADED',
  'BACKUP',
  'STOPPING',
  'MIGRATING',
  'STARTING',
  'HEALTHCHECK',
  'SUCCEEDED',
  'FAILED',
  'ROLLED_BACK',
  'ROLLING_BACK',
  'RECOVERY_REQUIRED',
]);
export function updateEvents(value: unknown): PanelUpdateEvent[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-80).flatMap((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const event = raw as Record<string, unknown>;
    if (
      typeof event.phase !== 'string' ||
      !phases.has(event.phase) ||
      typeof event.at !== 'number' ||
      !Number.isSafeInteger(event.at) ||
      event.at <= 0 ||
      event.at > Date.now() + 30000 ||
      typeof event.level !== 'string' ||
      !['info', 'success', 'warning', 'error'].includes(event.level)
    )
      return [];
    return [
      {
        phase: event.phase,
        at: event.at,
        level: event.level as PanelUpdateEvent['level'],
      },
    ];
  });
}
export function updatePresentation(
  raw: Record<string, unknown>,
  version: string,
): PanelUpdateProgress {
  const outcome =
    raw.outcome &&
    typeof raw.outcome === 'object' &&
    !Array.isArray(raw.outcome)
      ? (raw.outcome as Record<string, unknown>)
      : {};
  const healthVerified =
    raw.phase === 'SUCCEEDED' &&
    outcome.version === version &&
    typeof outcome.commit === 'string' &&
    /^[a-f0-9]{40,64}$/.test(outcome.commit) &&
    // Missing or truthy metadata is not evidence that the health probe passed.
    outcome.healthVerified === true;
  const completedStages = healthVerified
    ? [...PANEL_UPDATE_STAGES]
    : PANEL_UPDATE_STAGES.filter(
        (stage) =>
          Array.isArray(raw.completedStages) &&
          raw.completedStages.includes(stage),
      );
  return {
    completedStages,
    pluginConflicts: readPanelUpdatePluginConflicts(
      raw.pluginConflicts ?? outcome.pluginConflicts,
    ),
    events: updateEvents(raw.events),
    healthVerified,
    ...(healthVerified ? { verifiedCommit: String(outcome.commit) } : {}),
    ...(typeof raw.previousVersion === 'string' &&
    /^\d+\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?$/.test(raw.previousVersion)
      ? { previousVersion: raw.previousVersion }
      : {}),
    ...(typeof raw.pendingMigrations === 'number' &&
    Number.isSafeInteger(raw.pendingMigrations) &&
    raw.pendingMigrations >= 0
      ? { pendingMigrations: raw.pendingMigrations }
      : {}),
    ...(typeof raw.updatedAt === 'number' &&
    Number.isFinite(raw.updatedAt) &&
    raw.updatedAt > 0 &&
    raw.updatedAt <= Date.now() + 30000
      ? { lastContact: new Date(raw.updatedAt).toISOString() }
      : {}),
    ...(typeof raw.bytesReceived === 'number' &&
    Number.isSafeInteger(raw.bytesReceived) &&
    raw.bytesReceived >= 0 &&
    typeof raw.bytesTotal === 'number' &&
    Number.isSafeInteger(raw.bytesTotal) &&
    raw.bytesTotal > 0 &&
    raw.bytesReceived <= raw.bytesTotal &&
    raw.bytesTotal <= 128 * 1024 ** 2
      ? { bytesReceived: raw.bytesReceived, bytesTotal: raw.bytesTotal }
      : {}),
  };
}
