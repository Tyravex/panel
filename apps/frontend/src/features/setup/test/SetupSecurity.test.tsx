// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SmtpSetup } from "../ui/onboarding/SmtpSetup";
import { OwnerMfaSetup } from "../ui/onboarding/OwnerMfaSetup";
import en from "@/shared/i18n/locales/en/setup.json";
const mock = vi.hoisted(() => ({ smtpStatus: vi.fn(), saveSmtp: vi.fn(), verifySmtp: vi.fn(), removeSmtp: vi.fn(), enableMfaEnrollment: vi.fn(), username: "mailer" }));
vi.mock("../api/setup-security.api", () => ({ setupSecurityApi: mock }));
vi.mock("@/features/admin-settings/system/components/ConfigurationEditor", () => ({ ConfigurationEditor: () => null }));
vi.mock("@/features/profile/security/components/MfaSettings", () => ({ MfaSettings: () => <p>Existing authenticator enrollment</p> }));
vi.mock("@/features/admin-settings/system/hooks/useConfiguration", () => ({
    configurationKey: (section: string, sessionKey: string) => ["configuration", sessionKey, section],
    useConfiguration: (section: string) => ({ data: { version: 7, value: section === "mail" ? { host: "smtp.example.test", username: mock.username } : { mfaEnabled: false } }, isError: false }),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => (en.setup as Record<string, unknown>)[key] ?? key }) }));
beforeEach(() => { vi.resetAllMocks(); mock.username = "mailer"; mock.smtpStatus.mockResolvedValue({ configured: false, source: "missing" }); mock.saveSmtp.mockResolvedValue({}); mock.verifySmtp.mockResolvedValue({ verified: true }); mock.enableMfaEnrollment.mockResolvedValue({}); });
afterEach(cleanup);
function renderSecurity(mfa = false) { const client = new QueryClient(); render(<QueryClientProvider client={client}>{mfa ? <OwnerMfaSetup sessionKey="1:1"/> : <SmtpSetup sessionKey="1:1" permissions={["mail:read", "mail:manage"]}/>}</QueryClientProvider>); }
it("saves an explicitly entered SMTP password bound to the saved host and username without sending mail", async () => {
    renderSecurity();
    await screen.findByText(en.setup.credentialMissing);
    expect(mock.saveSmtp).not.toHaveBeenCalled();
    expect(mock.verifySmtp).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(en.setup.smtpCredential), { target: { value: "test-smtp-secret" } });
    fireEvent.change(screen.getByLabelText(en.setup.confirmationPassword), { target: { value: "test-owner-password" } });
    fireEvent.click(screen.getByRole("button", { name: en.setup.saveCredential }));
    await waitFor(() => expect(mock.saveSmtp).toHaveBeenCalledExactlyOnceWith({ host: "smtp.example.test", username: "mailer", password: "test-smtp-secret", confirmationPassword: "test-owner-password" }));
    await screen.findByText(en.setup.credentialSaved);
    expect((screen.getByLabelText(en.setup.smtpCredential) as HTMLInputElement).value).toBe("");
    expect(mock.verifySmtp).not.toHaveBeenCalled();
});
it("verifies a relay without authentication only after Owner confirmation and without asking for an SMTP password", async () => {
    mock.username = "";
    renderSecurity();
    await screen.findByText(en.setup.smtpNoAuth);
    expect(screen.queryByLabelText(en.setup.smtpCredential)).toBeNull();
    fireEvent.change(screen.getByLabelText(en.setup.confirmationPassword), { target: { value: "test-owner-password" } });
    fireEvent.click(screen.getByRole("button", { name: en.setup.verifyConnection }));
    await waitFor(() => expect(mock.verifySmtp).toHaveBeenCalledExactlyOnceWith("test-owner-password"));
    expect(mock.saveSmtp).not.toHaveBeenCalled();
});
it("keeps enrollment off until an explicit password-confirmed request and reuses the existing authenticator flow", async () => {
    renderSecurity(true);
    expect(mock.enableMfaEnrollment).not.toHaveBeenCalled();
    expect(screen.getByText("Existing authenticator enrollment")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(en.setup.confirmationPassword), { target: { value: "test-owner-password" } });
    fireEvent.click(screen.getByRole("button", { name: en.setup.enableEnrollment }));
    await waitFor(() => expect(mock.enableMfaEnrollment).toHaveBeenCalledExactlyOnceWith({ confirmationPassword: "test-owner-password", expectedVersion: 7 }));
});
