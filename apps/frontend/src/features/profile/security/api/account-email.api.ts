import type { AccountEmailStatus } from "@shared/types";
import { api } from "@/shared/api/client";
export const accountEmailApi = {
  status: async (signal?: AbortSignal) =>
    (await api.get<AccountEmailStatus>("/user/security/email", { signal }))
      .data,
  request: async (input: {
    email: string;
    confirmationPassword: string;
    code?: string;
  }) => (await api.post("/user/security/email/change", input)).data,
  cancel: async (id: string) =>
    (await api.delete(`/user/security/email/change/${encodeURIComponent(id)}`))
      .data,
};
