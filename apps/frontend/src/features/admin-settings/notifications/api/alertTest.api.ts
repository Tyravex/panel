import { api } from "@/shared/api/client";
import type { SystemTaskSummary, SystemAlertTestInput } from "@shared/types";

export const alertTestApi = {
  async send(
    confirmationPassword: string,
    options: Omit<SystemAlertTestInput, "confirmationPassword"> = {},
  ) {
    return (
      await api.post<Pick<SystemTaskSummary, "id" | "status">>(
        "/admin/system/alerts/test",
        { confirmationPassword, ...options },
      )
    ).data;
  },
};
