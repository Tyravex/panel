import { api } from "@/shared/api/client";
export const setupSecurityApi = {
    smtpStatus: (signal?: AbortSignal) => api.get<{
        configured: boolean;
        source: "stored" | "environment" | "missing";
    }>("/admin/setup/security/smtp-credential", { signal }).then(response => response.data),
    saveSmtp: (input: {
        host: string;
        username: string;
        password: string;
        confirmationPassword: string;
    }) => api.put("/admin/setup/security/smtp-credential", input),
    verifySmtp: (confirmationPassword: string) => api.post<{
        verified: true;
    }>("/admin/setup/security/smtp-connection", { confirmationPassword }).then(response => response.data),
    removeSmtp: (confirmationPassword: string) => api.delete("/admin/setup/security/smtp-credential", { data: { confirmationPassword } }),
    enableMfaEnrollment: (input: {
        confirmationPassword: string;
        expectedVersion: number;
    }) => api.post("/admin/setup/security/mfa-enrollment", input),
};
