import type {
  BackupReadiness,
  BackupStorageUsage,
  MailReadiness,
  SystemOperationHistory,
  SystemOperationHistoryQuery,
  SystemMailConnectionTestInput,
  SystemMailConnectionTestResult,
  SystemTaskSummary,
} from "@shared/types";
import { api } from "@/shared/api/client";

export const systemOperationsApi = {
  history: (params: SystemOperationHistoryQuery, signal?: AbortSignal) =>
    api
      .get<SystemOperationHistory>("/admin/system/operations", {
        params,
        signal,
      })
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
      .get<MailReadiness & { items: SystemTaskSummary[] }>(
        "/admin/system/mail",
        { signal },
      )
      .then((response) => response.data),
  create: (confirmationPassword: string) =>
    api.post("/admin/system/backups", { confirmationPassword }),
  verify: (id: string, confirmationPassword: string) =>
    api.post(`/admin/system/backups/${encodeURIComponent(id)}/verify`, {
      confirmationPassword,
    }),
  testMail: (confirmationPassword: string) =>
    api.post("/admin/system/mail/test", { confirmationPassword }),
  verifyMail: (input: SystemMailConnectionTestInput) =>
    api
      .post<SystemMailConnectionTestResult>(
        "/admin/system/mail/verify-connection",
        input,
      )
      .then((response) => response.data),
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
};
