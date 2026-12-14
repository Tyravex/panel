const path = require("node:path");
const protocol = require("./protocol.cjs");
const stages = [
  "download",
  "verify",
  "backup",
  "install",
  "migrate",
  "restart",
  "health",
];

/** Durable, bounded structured events only; never publish raw command output. */
function state(config, request, phase, extra = {}) {
  if (!protocol.phases.includes(phase)) throw Error("UPDATER_PHASE_INVALID");
  let previous;
  const file = path.join(config.queueDirectory, request.id + ".state.json");
  try {
    previous = protocol.message(file, config.key, "state");
  } catch {
    previous = null;
  }
  if (
    previous &&
    (previous.id !== request.id ||
      previous.deploymentId !== config.deploymentId ||
      previous.version !== request.version)
  )
    throw Error("UPDATER_STATE_IDENTITY_INVALID");
  const completedStages = [
    ...new Set([
      ...(previous?.completedStages || []),
      ...(extra.completedStages || []),
    ]),
  ].filter((value) => stages.includes(value));
  const at = Date.now(),
    changed = previous?.phase !== phase;
  const event = {
    phase,
    at,
    level: ["FAILED", "RECOVERY_REQUIRED"].includes(phase)
      ? "error"
      : phase === "ROLLING_BACK" || phase === "ROLLED_BACK"
        ? "warning"
        : ["SUCCEEDED", "DOWNLOADED", "PLANNED"].includes(phase)
          ? "success"
          : "info",
  };
  const events = [
    ...(previous?.events || []),
    ...(changed ? [event] : []),
  ].slice(-80);
  const fallback = {
    QUEUED: 0,
    VERIFYING: 5,
    DOWNLOADING: 15,
    PREPARING: 30,
    PLANNED: 100,
    DOWNLOADED: 100,
    BACKUP: 35,
    STOPPING: 55,
    MIGRATING: 65,
    STARTING: 80,
    HEALTHCHECK: 90,
    SUCCEEDED: 100,
    FAILED: 100,
    ROLLED_BACK: 100,
    RECOVERY_REQUIRED: 100,
    ROLLING_BACK: 90,
  };
  return {
    ...extra,
    format: 1,
    deploymentId: config.deploymentId,
    id: request.id,
    operation: request.operation,
    version: request.version,
    phase,
    updatedAt: at,
    revision: (Number(previous?.revision) || 0) + 1,
    completedStages,
    events,
    progress:
      request.operation === "INSTALL"
        ? phase === "SUCCEEDED"
          ? 100
          : Math.min(
              99,
              Math.floor((completedStages.length / stages.length) * 100),
            )
        : extra.bytesTotal > 0
          ? Math.min(
              99,
              Math.floor((extra.bytesReceived / extra.bytesTotal) * 100),
            )
          : fallback[phase],
    ...(previous?.previousVersion
      ? { previousVersion: previous.previousVersion }
      : {}),
    ...(extra.previousVersion
      ? { previousVersion: extra.previousVersion }
      : {}),
    ...(Number.isSafeInteger(
      extra.pendingMigrations ?? previous?.pendingMigrations,
    )
      ? {
          pendingMigrations:
            extra.pendingMigrations ?? previous.pendingMigrations,
        }
      : {}),
  };
}
module.exports = { state, stages };
