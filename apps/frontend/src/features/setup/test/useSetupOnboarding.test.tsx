// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SetupOnboardingState, SetupOnboardingCatalogItem } from "@shared/types";
import type { User } from "@/entities/User";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useSetupOnboarding } from "../model/useSetupOnboarding";
const mock = vi.hoisted(() => ({ state: vi.fn(), catalog: vi.fn(), preferences: vi.fn(), item: vi.fn(), complete: vi.fn() }));
vi.mock("../api/onboarding.api", () => ({ onboardingApi: mock }));
const entry: SetupOnboardingCatalogItem = { kind: "plugin", id: "example.official", name: "Official example", version: "1.0.0", sha256: "a".repeat(64), state: "AVAILABLE", source: "BUNDLED" };
let persisted: SetupOnboardingState;
beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.setState({ user: { id: 1, roles: ["Owner"], permissions: ["settings:read"] } as User, sessionVersion: 1 });
    persisted = { preferences: { plugins: [], eggs: [], smtp: false, mfa: false, officialAddons: true }, items: [], completed: false };
    mock.state.mockImplementation(() => Promise.resolve(structuredClone(persisted)));
    mock.catalog.mockResolvedValue({ plugins: [entry], eggs: [], errors: [] });
    mock.preferences.mockImplementation(preferences => { persisted.preferences = preferences; return Promise.resolve(persisted); });
    mock.item.mockImplementation(input => { const outcome = { ...input, status: "SUCCEEDED", startedAt: "2026-12-11T00:00:00Z", leaseExpiresAt: "2026-12-11T00:10:00Z" }; persisted.items.push(outcome); return Promise.resolve(outcome); });
});
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }); });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return renderHook(() => useSetupOnboarding("1:1"), { wrapper: ({ children }: {
        children: ReactNode;
    }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> }); }
it("loads the checklist without installing anything, then persists one explicit action and its integrity", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.catalog.isSuccess).toBe(true));
    expect(mock.item).not.toHaveBeenCalled();
    expect(mock.complete).not.toHaveBeenCalled();
    await act(async () => result.current.install(entry));
    expect(mock.item).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ kind: entry.kind, id: entry.id, version: entry.version, sha256: entry.sha256, requestId: expect.stringMatching(/^[a-f0-9-]{36}$/) }));
    expect(result.current.state.data?.items[0].status).toBe("SUCCEEDED");
    await act(async () => result.current.install(entry));
    expect(mock.item).toHaveBeenCalledTimes(1);
});
it("does not replay an uncertain item request even if reconciliation finds no saved outcome", async () => {
    mock.item.mockRejectedValue(new Error("response lost"));
    const { result } = mount();
    await waitFor(() => expect(result.current.catalog.isSuccess).toBe(true));
    await act(async () => result.current.install(entry));
    expect(result.current.error).toBe(true);
    expect(result.current.uncertain).toContain(`${entry.kind}:${entry.id}`);
    await act(async () => result.current.install(entry));
    expect(mock.item).toHaveBeenCalledTimes(1);
});
it("stops the action chain when the Owner session changes after preferences are saved", async () => {
    let finish: ((value: SetupOnboardingState) => void) | undefined;
    mock.preferences.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { result } = mount();
    await waitFor(() => expect(result.current.catalog.isSuccess).toBe(true));
    let request: Promise<void>;
    act(() => { request = result.current.install(entry); });
    await waitFor(() => expect(mock.preferences).toHaveBeenCalledTimes(1));
    useAuthStore.setState({ user: { id: 2, roles: [], permissions: [] } as unknown as User, sessionVersion: 2 });
    await act(async () => { finish!(persisted); await request; });
    expect(mock.item).not.toHaveBeenCalled();
});
it("uses the latest persisted result so an earlier failure cannot replay a completed item", async () => {
    const base = { kind: entry.kind, id: entry.id, version: entry.version, sha256: entry.sha256, requestId: "11111111-1111-4111-8111-111111111111", startedAt: "2026-12-11T00:00:00Z", leaseExpiresAt: "2026-12-11T00:10:00Z" };
    persisted.items = [{ ...base, status: "FAILED" }, { ...base, requestId: "22222222-2222-4222-8222-222222222222", status: "SUCCEEDED" }];
    const { result } = mount();
    await waitFor(() => expect(result.current.catalog.isSuccess).toBe(true));
    await act(async () => result.current.install(entry));
    expect(mock.item).not.toHaveBeenCalled();
});
it("allows explicit re-enabling of a disabled official plugin even after an earlier successful installation", async () => {
    persisted.items = [{ kind: entry.kind, id: entry.id, version: entry.version, sha256: entry.sha256, requestId: "11111111-1111-4111-8111-111111111111", startedAt: "2026-12-11T00:00:00Z", leaseExpiresAt: "2026-12-11T00:10:00Z", status: "SUCCEEDED" }];
    const { result } = mount();
    await waitFor(() => expect(result.current.catalog.isSuccess).toBe(true));
    await act(async () => result.current.install({ ...entry, state: "DISABLED" }));
    expect(mock.item).toHaveBeenCalledTimes(1);
});
