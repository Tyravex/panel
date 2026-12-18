import type { SystemDiagnostics } from "@shared/types";
import { api } from "@/shared/api/client";
export const diagnosticsApi = {
  read: async (signal?: AbortSignal) =>
    (await api.get<SystemDiagnostics>("/admin/system/diagnostics", { signal }))
      .data,
};
