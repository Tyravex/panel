// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@/entities/User";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSetupOnboardingPage } from "@/pages/admin/setup/AdminSetupOnboardingPage";
import en from "@/shared/i18n/locales/en/setup.json";
const mock = vi.hoisted(() => ({ state: vi.fn(), catalog: vi.fn(), preferences: vi.fn(), item: vi.fn(), complete: vi.fn() }));
vi.mock("../api/onboarding.api", () => ({ onboardingApi: mock }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => (en.setup as Record<string, unknown>)[key] ?? key }) }));
beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.setState({ user: { id: 1, roles: ["Owner"], permissions: ["settings:read"] } as User, sessionVersion: 1 });
    mock.state.mockResolvedValue({ preferences: { plugins: [], eggs: [], smtp: false, mfa: false, officialAddons: true }, items: [], completed: false });
    mock.catalog.mockResolvedValue({ plugins: [{ kind: "plugin", id: "example.official", name: "Verified official entry", version: "1.0.0", sha256: "a".repeat(64), state: "AVAILABLE", source: "BUNDLED" }], eggs: [], errors: [] });
    mock.preferences.mockResolvedValue({});
    mock.item.mockResolvedValue({ status: "SUCCEEDED" });
});
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }); });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><MemoryRouter><AdminSetupOnboardingPage /></MemoryRouter></QueryClientProvider>); }
it("requires an explicit confirmation before installing a verified catalog entry", async () => {
    mount();
    await screen.findByText("Verified official entry");
    expect(mock.item).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: en.setup.installItem }));
    await screen.findByRole("dialog");
    expect(mock.item).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: en.setup.confirm }));
    await waitFor(() => expect(mock.item).toHaveBeenCalledTimes(1));
    expect(mock.item).toHaveBeenCalledWith(expect.objectContaining({ id: "example.official", version: "1.0.0", sha256: "a".repeat(64) }));
});
it("does not request the checklist or its catalog for an account without Owner", () => {
    useAuthStore.setState({ user: { id: 2, roles: ["User"], permissions: ["settings:read"] } as User });
    mount();
    expect(screen.getByRole("alert").textContent).toBe(en.setup.ownerOnly);
    expect(mock.state).not.toHaveBeenCalled();
    expect(mock.catalog).not.toHaveBeenCalled();
});
