import { api } from "@/shared/api/client";
import type {
  AuditFilters,
  AuditResponse,
  AuditRetentionSettings,
} from "@shared/types";

export const adminAuditApi = {
  list: (params: AuditFilters, signal: AbortSignal) =>
    api
      .get<AuditResponse>("/admin/audit", { params, signal })
      .then((response) => response.data),
  export: (params: AuditFilters) =>
    api
      .get<Blob>("/admin/audit/export", { params, responseType: "blob" })
      .then((response) => response.data),
  retention: (signal: AbortSignal) =>
    api
      .get<AuditRetentionSettings>("/admin/audit/retention", { signal })
      .then((response) => response.data),
  saveRetention: (
    retentionDays: number | null,
    expectedUpdatedAt: string | null,
  ) =>
    api
      .patch<AuditRetentionSettings>("/admin/audit/retention", {
        retentionDays,
        expectedUpdatedAt,
      })
      .then((response) => response.data),
};
