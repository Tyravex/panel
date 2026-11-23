import { api } from "@/shared/api/client";
export interface OverviewData {
  measuredAt: string;
  services: { installStatus: string; _count: number }[] | null;
  users: number | null;
  nodes:
    | {
        id: string;
        name: string;
        status: string;
        lastSeenAt: string | null;
        _count: { services: number };
      }[]
    | null;
  eggs: { isEnabled: boolean; _count: number }[] | null;
  plugins: { status: string; _count: number }[] | null;
  activeJobs: number | null;
}
export const loadOverview = async (signal: AbortSignal) =>
  (await api.get<OverviewData>("/admin/overview", { signal })).data;
