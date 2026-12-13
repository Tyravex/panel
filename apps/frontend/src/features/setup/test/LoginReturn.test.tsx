// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LoginPage } from "@/pages/auth/LoginPage";
const mock = vi.hoisted(() => ({ login: vi.fn(), completeMfa: vi.fn() }));
vi.mock("@/features/auth/hooks/useAuth", () => ({ useAuth: () => mock }));
vi.mock("@/shared/api/client", () => ({ api: { get: () => Promise.resolve({ data: { enabled: false } }) } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/features/auth/components/AuthCard", () => ({ AuthCard: ({ children }: {
        children: ReactNode;
    }) => <div>{children}</div> }));
vi.mock("@/features/auth/components/AuthHeader", () => ({ AuthHeader: () => null }));
beforeEach(() => { vi.resetAllMocks(); mock.login.mockResolvedValue(true); mock.completeMfa.mockResolvedValue(true); });
afterEach(cleanup);
function mount(returnTo: string) { render(<MemoryRouter initialEntries={[`/login?returnTo=${encodeURIComponent(returnTo)}`]}><Routes><Route path="/login" element={<LoginPage />}/><Route path="/dashboard" element={<p>Dashboard destination</p>}/><Route path="/admin/setup/onboarding" element={<p>Setup destination</p>}/></Routes></MemoryRouter>); }
function passwordLogin() { fireEvent.change(screen.getByLabelText("auth.login.identity"), { target: { value: "owner" } }); fireEvent.change(screen.getByLabelText("auth.login.password"), { target: { value: "test-owner-password" } }); fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" })); }
it("returns the newly logged-in Owner to the setup checklist", async () => { mount("/admin/setup/onboarding"); passwordLogin(); expect(await screen.findByText("Setup destination")).toBeTruthy(); });
it("preserves the setup destination through a second-factor challenge", async () => { mock.login.mockResolvedValue({ challengeToken: "test-challenge" }); mount("/admin/setup/onboarding"); passwordLogin(); fireEvent.change(await screen.findByLabelText("auth.security.code"), { target: { value: "123456" } }); fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" })); expect(await screen.findByText("Setup destination")).toBeTruthy(); expect(mock.completeMfa).toHaveBeenCalledWith("test-challenge", "123456"); });
it.each(["https://example.test/", "//example.test/", "/admin/setup/onboarding?external=1", "/admin/users"])("rejects an unapproved login return destination %s", async (destination) => { mount(destination); passwordLogin(); expect(await screen.findByText("Dashboard destination")).toBeTruthy(); });
