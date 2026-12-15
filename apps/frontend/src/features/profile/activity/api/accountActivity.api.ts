import type { AccountActivityPage } from "@shared/types";
import { api } from "@/shared/api/client";
export async function accountActivity(
  params: { days: number; group: string; page: number },
  signal?: AbortSignal,
) {
  return (
    await api.get<AccountActivityPage>("/user/security/activity", {
      params,
      signal,
    })
  ).data;
}
