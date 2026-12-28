// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  render,
  cleanup,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import { PanelUpdateInstaller } from "../components/PanelUpdateInstaller";
import { panelUpdatesApi } from "../api/panelUpdates.api";

const state = vi.hoisted(() => ({
  permissions: ["settings:manage", "system:manage", "backup:create"],
  status: "SUCCEEDED",
  refetch: vi.fn(),
  expiresAt: 0,
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ user: { permissions: state.permissions } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
vi.mock("../api/panelUpdates.api", () => ({
  panelUpdatesApi: {
    install: vi.fn().mockResolvedValue({}),
    plan: vi.fn(),
    download: vi.fn(),
  },
}));
vi.mock("../hooks/usePanelInstaller", () => ({
  usePanelInstaller: () => ({
    isPending: false,
    isError: false,
    refetch: state.refetch,
    data: {
      executor: { available: true, reason: "READY" },
      operations: [
        {
          id: "plan-task",
          status: state.status,
          phase: "PLANNED",
          operation: "PLAN",
          version: "1.0.1",
          createdAt: new Date().toISOString(),
          plan: {
            id: "plan-task",
            planHash: "a".repeat(64),
            version: "1.0.1",
            previousVersion: "1.0.0",
            expiresAt: state.expiresAt,
            pendingMigrations: [
              { name: "20261213030000_panel_update_installer" },
            ],
          },
        },
      ],
    },
  }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  state.status = "SUCCEEDED";
  state.permissions = ["settings:manage", "system:manage", "backup:create"];
  state.expiresAt = Date.now() + 600000;
  vi.clearAllMocks();
});
it("requires migration approval and password before sending the reviewed plan", async () => {
  render(<PanelUpdateInstaller version="1.0.1" />);
  fireEvent.click(
    screen.getByRole("button", { name: "panelUpdates.installer.review" }),
  );
  const install = screen.getByRole("button", {
    name: "panelUpdates.installer.install",
  }) as HTMLButtonElement;
  expect(install.disabled).toBe(true);
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "confirmation-only" } },
  );
  expect(install.disabled).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "panelUpdates.installer.approveMigrations",
    }),
  );
  fireEvent.click(install);
  await waitFor(() =>
    expect(panelUpdatesApi.install).toHaveBeenCalledWith({
      planId: "plan-task",
      planHash: "a".repeat(64),
      confirmationPassword: "confirmation-only",
      approveMigrations: true,
      approvePrerelease: false,
    }),
  );
});
it("blocks another operation when the previous outcome is unknown", () => {
  state.status = "UNKNOWN";
  render(<PanelUpdateInstaller version="1.0.1" />);
  for (const name of ["plan", "download", "review"])
    expect(
      (
        screen.getByRole("button", {
          name: `panelUpdates.installer.${name}`,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
});
it("does not allow installation without backup permission", () => {
  state.permissions = ["settings:manage", "system:manage"];
  render(<PanelUpdateInstaller version="1.0.1" />);
  expect(
    (
      screen.getByRole("button", {
        name: "panelUpdates.installer.review",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});

it("disables a reviewed plan when it expires while the confirmation dialog is idle", () => {
  vi.useFakeTimers();
  state.expiresAt = Date.now() + 1000;
  render(<PanelUpdateInstaller version="1.0.1" />);
  const review = screen.getByRole("button", {
    name: "panelUpdates.installer.review",
  }) as HTMLButtonElement;
  fireEvent.click(review);
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "confirmation-only" } },
  );
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "panelUpdates.installer.approveMigrations",
    }),
  );
  const install = screen.getByRole("button", {
    name: "panelUpdates.installer.install",
  }) as HTMLButtonElement;
  expect(install.disabled).toBe(false);
  act(() => vi.advanceTimersByTime(1000));
  expect(install.disabled).toBe(true);
  expect(review.disabled).toBe(true);
  expect(panelUpdatesApi.install).not.toHaveBeenCalled();
});
