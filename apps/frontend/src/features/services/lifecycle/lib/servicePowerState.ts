export interface ServicePowerOperation {
  type: string;
  status: string;
  outcomeUnknown?: boolean;
}

export type ServicePowerState =
  | "running"
  | "stopped"
  | "starting"
  | "stopping"
  | "restarting"
  | "queued"
  | "busy"
  | "unknown";

export function servicePowerState(
  running?: boolean,
  operation?: ServicePowerOperation | null,
): ServicePowerState {
  if (operation?.outcomeUnknown) return "unknown";
  if (operation) {
    if (operation.status !== "RUNNING") return "queued";
    switch (operation.type) {
      case "START":
        return "starting";
      case "STOP":
      case "KILL":
        return "stopping";
      case "RESTART":
        return "restarting";
      default:
        return "busy";
    }
  }
  return running === undefined ? "unknown" : running ? "running" : "stopped";
}

export function visiblePowerActions(state: ServicePowerState) {
  switch (state) {
    case "running":
      return ["STOP", "RESTART"] as const;
    case "stopped":
    case "starting":
      return ["START"] as const;
    case "stopping":
      return ["STOP"] as const;
    case "restarting":
      return ["RESTART"] as const;
    case "queued":
    case "busy":
      return [];
    default:
      return ["START", "STOP"] as const;
  }
}
