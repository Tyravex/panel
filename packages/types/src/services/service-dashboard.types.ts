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
  serviceId: string;
  availability: "available" | "agent-offline" | "not-installed" | "unavailable";
  running: boolean | null;
  memoryBytes: number | null;
  cpuPercent: number | null;
  diskBytes: number | null;
  measuredAt: string | null;
}
