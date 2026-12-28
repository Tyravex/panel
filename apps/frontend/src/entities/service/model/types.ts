export interface WorkspaceService {
  access?: import("@shared/types").ServiceAccessSummary;
  id: string;
  isMinecraft?: boolean;
  name: string;
  description?: string | null;
  connectionAddress?: string | null;
  category?: { key: string; name: string } | null;
  installStatus?: string | null;
  memoryMb?: number | null;
  cpuPercent?: number | null;
  diskMb?: number | null;
  egg?: { key: string; name?: string; version?: string } | null;
}
