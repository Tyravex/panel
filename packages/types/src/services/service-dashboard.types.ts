import type {
  MinecraftPlayerStatus,
  MinecraftServerIcon,
} from "./minecraft/minecraft-tools.types";

export const SERVICE_DASHBOARD_PAGE_SIZE = 12;
export interface ServiceDescriptionInput {
  description: string;
  expectedUpdatedAt: string;
}
export interface ServiceDescriptionResult {
  id: string;
  description: string | null;
  updatedAt: string;
}
export interface ServiceCardMetrics {
  startedAt?: string | null;
  /** Process observation time, independent of resource sample age and start time. */
  observedAt?: string | null;
  activeOperation?: {
    id: string;
    type: string;
    status: string;
    outcomeUnknown: boolean;
  } | null;
  minecraft?: {
    players: MinecraftPlayerStatus | null;
    icon: MinecraftServerIcon | null;
    /** Optional presentation is being refreshed independently of telemetry. */
    refreshing?: boolean;
  };
  serviceId: string;
  availability: "available" | "agent-offline" | "not-installed" | "unavailable";
  running: boolean | null;
  memoryBytes: number | null;
  cpuPercent: number | null;
  diskBytes: number | null;
  measuredAt: string | null;
}
