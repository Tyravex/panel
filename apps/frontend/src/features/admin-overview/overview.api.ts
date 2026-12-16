import type { OverviewData } from "@shared/types";
export type { OverviewData } from "@shared/types";
import { api } from "@/shared/api/client";
export const loadOverview = async (signal: AbortSignal) =>
  (await api.get<OverviewData>("/admin/overview", { signal })).data;
