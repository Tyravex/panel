// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AccountApiKey } from "@shared/types";
import { CredentialList } from "../CredentialList";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("marks an API key expired without requiring a request or user interaction", () => {
  vi.useFakeTimers();
  const now = Date.UTC(2026, 11, 16, 12);
  vi.setSystemTime(now);
  const item: AccountApiKey = {
    id: "key",
    label: "Integration",
    prefix: "tyx_fixture",
    scopes: ["services:read"],
    serviceIds: ["service"],
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 1000).toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  const view = render(<CredentialList items={[item]} onRevoke={vi.fn()} />);
  expect(screen.getByText("profile.account.active")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "profile.account.revoke" }),
  ).toBeTruthy();

  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("profile.account.inactive")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "profile.account.revoke" }),
  ).toBeNull();

  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
