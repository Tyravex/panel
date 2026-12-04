// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServiceSoftwareChangePage } from "@/pages/services/ServiceSoftwareChangePage";
import { resolveWorkspaceProfile } from "../../workspace/profiles/workspaceProfiles";
import type { ServiceSoftwareIdentity } from "@shared/types";
import { useState, type ReactNode } from "react";
vi.mock("../../settings/ServiceSettingsShell", () => ({
  ServiceSettingsShell: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock("../../workspace/layout/ServiceWorkspacePageShell", () => ({
  ServiceWorkspacePageShell: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));
const mocks = vi.hoisted(() => ({
  preview: vi.fn(),
  apply: vi.fn(),
  view: {} as Record<string, unknown>,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../hooks/useServiceSoftware", () => ({
  useServiceSoftware: () => ({
    data: mocks.view,
    isPending: false,
    isError: false,
  }),
}));
vi.mock("../api/softwareApi", () => ({
  softwareApi: { preview: mocks.preview, apply: mocks.apply },
}));
let client: QueryClient;
beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.view = {
    serviceId: "s1",
    serviceName: "Test",
    expectedUpdatedAt: "revision",
    canManage: true,
    agentReady: true,
    active: null,
    egg: { id: "egg" },
    identity: { family: "minecraft", engine: "vanilla", gameVersion: "1.21.4" },
    eggs: [{ id: "egg", name: "Vanilla", version: "1" }],
    engines: [
      { id: "vanilla", name: "Vanilla", available: true },
      { id: "forge", name: "Forge", available: false },
    ],
  };
  mocks.preview.mockResolvedValue({
    id: "plan",
    action: "RESET",
    target: { engine: "vanilla", gameVersion: "1.21.4" },
    warnings: [],
    replaces: ["all-service-data"],
    preserves: [],
    backupRequired: true,
  });
  mocks.apply.mockResolvedValue({ status: "COMPLETED" });
});
afterEach(() => {
  cleanup();
  client.clear();
});
function open(action: string, admin = false) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[
          `${admin ? "/admin" : ""}/services/s1/software/change?action=${action}`,
        ]}
      >
        <Routes>
          <Route
            path={`${admin ? "/admin" : ""}/services/:id/software/change`}
            element={<WizardFixture admin={admin} />}
          />
          <Route
            path="/services/:id/software"
            element={<div>software result</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
function WizardFixture({ admin }: { admin: boolean }) {
  const [, update] = useState(0);
  return (
    <>
      <button onClick={() => update((value) => value + 1)}>
        fixture-refresh
      </button>
      <ServiceSoftwareChangePage admin={admin} />
    </>
  );
}
it("invalidates an earlier preview when a failed operation starts blocking new changes", async () => {
  open("CHANGE");
  fireEvent.click(
    screen.getByRole("button", { name: "services.software.preview" }),
  );
  await screen.findByRole("button", { name: "services.software.apply" });
  mocks.view.active = {
    id: "failed-plan",
    status: "FAILED",
    phase: "RECOVERY_REQUIRED",
    progress: 0,
    backupId: "backup-1",
    errorCode: "SOFTWARE_PUBLISH_FAILED",
  };
  fireEvent.click(screen.getByRole("button", { name: "fixture-refresh" }));
  expect(
    screen.queryByRole("button", { name: "services.software.apply" }),
  ).toBeNull();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "services.software.restore" })
      .getAttribute("href"),
  ).toContain("restore=failed-plan");
  fireEvent.click(
    screen.getByRole("link", { name: "services.software.restore" }),
  );
  expect(
    screen.queryByRole("button", { name: "services.software.apply" }),
  ).toBeNull();
  expect(mocks.apply).not.toHaveBeenCalled();
});
it("requires an explicit preview and exact service name before a clean installation", async () => {
  open("RESET");
  expect(mocks.preview).not.toHaveBeenCalled();
  expect(mocks.apply).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "services.software.preview" }),
  );
  const execute = await screen.findByRole("button", {
    name: "services.software.apply",
  });
  expect((execute as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("services.software.confirmReset"), {
    target: { value: "test" },
  });
  expect((execute as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("services.software.confirmReset"), {
    target: { value: "Test" },
  });
  fireEvent.click(execute);
  await waitFor(() =>
    expect(mocks.apply).toHaveBeenCalledWith("s1", "plan", "Test"),
  );
});
it("keeps a destructive administrative preview disabled without reset permission", () => {
  mocks.view.canReset = false;
  open("RESET", true);
  expect(
    (
      screen.getByRole("button", {
        name: "services.software.preview",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(mocks.preview).not.toHaveBeenCalled();
});
it("keeps unsupported installers disabled and invalidates a preview after changing inputs", async () => {
  open("CHANGE");
  expect(
    (screen.getByRole("option", { name: /Forge/ }) as HTMLOptionElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "services.software.preview" }),
  );
  await screen.findByRole("button", { name: "services.software.apply" });
  fireEvent.change(
    screen.getByLabelText("services.software.fields.gameVersion"),
    { target: { value: "" } },
  );
  expect(
    screen.queryByRole("button", { name: "services.software.apply" }),
  ).toBeNull();
  expect(
    (
      screen.getByLabelText(
        "services.software.fields.gameVersion",
      ) as HTMLInputElement
    ).value,
  ).toBe("");
  expect(mocks.apply).not.toHaveBeenCalled();
});
it.each([
  ["paper", "plugins"],
  ["fabric", "modded"],
  ["custom", "custom"],
  ["vanilla", "vanilla"],
])(
  "selects the Minecraft %s layout from software identity",
  (engine, variant) => {
    const identity = {
      family: "minecraft",
      engine: "vanilla",
      detectedEngine: engine,
    } as ServiceSoftwareIdentity;
    const profile = resolveWorkspaceProfile(
      "server",
      "tyravex.minecraft.java.vanilla",
      identity,
    );
    expect(profile.variant).toBe(variant);
    expect(profile.sections).toContain("software");
    expect(profile.sections).not.toContain("environment");
    expect(profile.upcoming).toEqual([]);
  },
);
