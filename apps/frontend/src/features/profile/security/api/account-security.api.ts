import type { AccountSessions, MfaStatus } from "@shared/types";
import { api } from "@/shared/api/client";
export const accountSecurityApi = {
  mfa: (signal?: AbortSignal) =>
    api
      .get<MfaStatus>("/user/security/mfa", { signal })
      .then((response) => response.data),
  sessions: (signal?: AbortSignal) =>
    api
      .get<AccountSessions>("/user/security/sessions", { signal })
      .then((response) => response.data),
  setup: (confirmationPassword: string) =>
    api
      .post<{
        secret: string;
        uri: string;
      }>("/user/security/mfa/setup", { confirmationPassword })
      .then((response) => response.data),
  confirm: (code: string) =>
    api
      .post<{ recoveryCodes: string[] }>("/user/security/mfa/confirm", { code })
      .then((response) => response.data),
  regenerate: (confirmationPassword: string, code: string) =>
    api
      .post<{
        recoveryCodes: string[];
      }>("/user/security/mfa/recovery-codes", { confirmationPassword, code })
      .then((response) => response.data),
  disable: (confirmationPassword: string, code: string) =>
    api.post("/user/security/mfa/disable", { confirmationPassword, code }),
  revoke: (id: string, confirmationPassword: string) =>
    api.delete(`/user/security/sessions/${encodeURIComponent(id)}`, {
      data: { confirmationPassword },
    }),
  revokeOthers: (confirmationPassword: string) =>
    api.post("/user/security/sessions/revoke-others", { confirmationPassword }),
};
