import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { accountSecurityApi } from "../../security/api/account-security.api";
import {
  credentialsApi,
  type CredentialInput,
  type CredentialKind,
} from "../api/accountCredentials.api";
export function useAccountCredentials(kind: CredentialKind) {
  const id = useAuthStore((state) => state.user?.id),
    version = useAuthStore((state) => state.sessionVersion),
    client = useQueryClient();
  const sessionKey = `${id}:${version}`,
    queryKey = ["account-credentials", kind, sessionKey];
  const current = () => {
    const state = useAuthStore.getState();
    return state.user?.id === id && state.sessionVersion === version;
  };
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => credentialsApi.list(kind, signal),
    retry: false,
    gcTime: 0,
    enabled: !!id,
  });
  const services = useQuery({
    queryKey: ["account-api-services", sessionKey],
    queryFn: ({ signal }) => credentialsApi.services(signal),
    retry: false,
    gcTime: 0,
    enabled: !!id && kind === "api",
  });
  const mfa = useQuery({
    queryKey: ["account-mfa", sessionKey],
    queryFn: ({ signal }) => accountSecurityApi.mfa(signal),
    retry: false,
    gcTime: 0,
    enabled: !!id,
  });
  const refresh = async () => {
    if (current()) await client.invalidateQueries({ queryKey });
  };
  const create = useMutation({
    mutationFn: (input: CredentialInput) => {
      if (!current()) throw new Error("ACCOUNT_SESSION_CHANGED");
      return credentialsApi.create(kind, input);
    },
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: (input: {
      id: string;
      confirmationPassword: string;
      code?: string;
    }) => {
      if (!current()) throw new Error("ACCOUNT_SESSION_CHANGED");
      return credentialsApi.revoke(kind, input.id, {
        confirmationPassword: input.confirmationPassword,
        ...(input.code ? { code: input.code } : {}),
      });
    },
    onSuccess: refresh,
  });
  return { query, services, mfa, create, revoke, current, sessionKey };
}
