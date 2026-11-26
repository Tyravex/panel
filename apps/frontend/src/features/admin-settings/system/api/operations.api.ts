import type {
  BackupReadiness,
  MailReadiness,
  SystemDiagnostics,
  SystemTaskSummary,
  BackupStorageUsage,
} from "@shared/types";
import { api } from "@/shared/api/client";
export const systemOperationsApi = {
  diagnostics: (signal?: AbortSignal) =>
    api
      .get<SystemDiagnostics>("/admin/system/diagnostics", { signal })
      .then((response) => response.data),
  backups: (signal?: AbortSignal) =>
    api
      .get<{
        readiness: BackupReadiness;
        storage: BackupStorageUsage;
        items: SystemTaskSummary[];
      }>("/admin/system/backups", { signal })
      .then((response) => response.data),
  mail: (signal?: AbortSignal) =>
    api
      .get<
        MailReadiness & { items: SystemTaskSummary[] }
      >("/admin/system/mail", { signal })
      .then((response) => response.data),
  create: (confirmationPassword: string) =>
    api.post("/admin/system/backups", { confirmationPassword }),
  verify: (id: string, confirmationPassword: string) =>
    api.post(`/admin/system/backups/${encodeURIComponent(id)}/verify`, {
      confirmationPassword,
    }),
  download: async (id: string, confirmationPassword: string) => {
    const response = await api.post<Blob>(
      `/admin/system/backups/${encodeURIComponent(id)}/download`,
      { confirmationPassword },
      { responseType: "blob" },
    );
    const url = URL.createObjectURL(response.data),
      link = document.createElement("a");
    link.href = url;
    link.download = `tyravex-${id}.tvxbackup`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  testMail: (confirmationPassword: string) =>
    api.post("/admin/system/mail/test", { confirmationPassword }),
};
