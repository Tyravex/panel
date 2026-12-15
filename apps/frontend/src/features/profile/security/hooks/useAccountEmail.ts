import { useQuery } from "@tanstack/react-query";
import { accountEmailApi } from "../api/account-email.api";
export function useAccountEmail(sessionKey: string) {
  return useQuery({
    queryKey: ["account-email", sessionKey],
    queryFn: ({ signal }) => accountEmailApi.status(signal),
    retry: false,
    gcTime: 0,
  });
}
