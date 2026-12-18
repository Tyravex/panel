// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AccountsOverview } from "../AccountsOverview";
const calls = vi.hoisted(() => ({ summary: vi.fn() }));
vi.mock("../../components/RegistrationSettingsCard", () => ({
  RegistrationSettingsCard: () => <div>registration-settings</div>,
}));
vi.mock("../../users/default-role/components/DefaultRoleOverview", () => ({
  DefaultRoleOverview: () => <div>default-role-settings</div>,
}));
vi.mock("../../system/components/ConfigurationSummary", () => ({
  ConfigurationSummary: (props: {
    section: string;
    view?: string;
    sessionKey: string;
    permissions: readonly string[];
  }) => {
    calls.summary(props);
    return <div>{`security-${props.view}`}</div>;
  },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("keeps registration/default role separate from the security-read permission", () => {
  render(<AccountsOverview permissions={["settings:read"]} sessionKey="7:0" />);
  expect(screen.getByText("registration-settings")).toBeTruthy();
  expect(screen.getByText("default-role-settings")).toBeTruthy();
  expect(calls.summary).not.toHaveBeenCalled();
});
it("shows security sections without mounting registration or default-role requests for security-only readers", () => {
  render(<AccountsOverview permissions={["security:read"]} sessionKey="9:2" />);
  expect(screen.queryByText("registration-settings")).toBeNull();
  expect(screen.queryByText("default-role-settings")).toBeNull();
  expect(calls.summary.mock.calls.map(([props]) => props.view)).toEqual([
    "login",
    "sessions",
    "mfa",
    "accounts",
  ]);
  expect(
    calls.summary.mock.calls.every(
      ([props]) =>
        props.section === "security" &&
        props.sessionKey === "9:2" &&
        props.permissions.join() === "security:read",
    ),
  ).toBe(true);
});
it("does not mount controls or API consumers based on unrelated administration permissions", () => {
  const view = render(
    <AccountsOverview
      permissions={["mail:read", "user:read"]}
      sessionKey="7:0"
    />,
  );
  expect(view.container.textContent).toBe("");
  expect(calls.summary).not.toHaveBeenCalled();
});
