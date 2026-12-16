import type { ServiceChoice, CredentialInput } from "@shared/types";
export type { ServiceChoice, CredentialInput } from "@shared/types";
import type {
  AccountApiKey,
  AccountCredentialList,
  AccountSshKey,
} from "@shared/types";
import { api } from "@/shared/api/client";
export type CredentialKind = "api" | "ssh";
const path = (kind: CredentialKind) =>
  `/user/security/credentials/${kind}-keys`;
export const credentialsApi = {
  list: async (kind: CredentialKind, signal?: AbortSignal) =>
    (
      await api.get<AccountCredentialList<AccountApiKey | AccountSshKey>>(
        path(kind),
        { signal },
      )
    ).data,
  services: async (signal?: AbortSignal) =>
    (
      await api.get<ServiceChoice[]>("/user/security/credentials/services", {
        signal,
      })
    ).data,
  create: async (kind: CredentialKind, input: CredentialInput) =>
    (await api.post<{ id: string; token?: string }>(path(kind), input)).data,
  revoke: async (
    kind: CredentialKind,
    id: string,
    input: { confirmationPassword: string; code?: string },
  ) =>
    (
      await api.delete(`${path(kind)}/${encodeURIComponent(id)}`, {
        data: input,
      })
    ).data,
};
