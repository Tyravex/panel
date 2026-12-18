import { api } from "@/shared/api/client";
import type { SystemTaskSummary } from "@shared/types";

export const alertTestApi = {
  async send(confirmationPassword: string) {
    return (
      await api.post<Pick<SystemTaskSummary, "id" | "status">>(
        "/admin/system/alerts/test",
        { confirmationPassword },
      )
    ).data;
  },
};
