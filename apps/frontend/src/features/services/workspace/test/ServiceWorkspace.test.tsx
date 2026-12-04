// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { ServiceWorkspace } from "../ServiceWorkspace";
import type { ServicePermission } from "@shared/types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../hooks/useServiceRuntime", () => ({
  useServiceRuntime: () => ({ isSuccess: false }),
}));
vi.mock("../../components/ServiceStatus", () => ({
  ServiceStatus: () => null,
}));
vi.mock("@/features/service-files/components/RuntimeFileExplorer", () => ({
  RuntimeFileExplorer: () => <div>Project files editor</div>,
}));
vi.mock("../../configuration/components/OwnerServiceEnvironmentEditor", () => ({
  OwnerServiceEnvironmentEditor: () => <div>Environment editor</div>,
}));
vi.mock("../../installation/components/ServiceInstallationCenter", () => ({
  ServiceInstallationCenter: ({ children }: { children: React.ReactNode }) => (
    <div>Installation{children}</div>
  ),
}));
const clients: QueryClient[] = [];
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  vi.unstubAllGlobals();
});
const renderWorkspace = (
  category: string,
  installStatus = "INSTALLED",
  permissions?: ServicePermission[],
) => {
  const client = new QueryClient();
  clients.push(client);
  return renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ServiceWorkspace
        service={{
          id: "service-1",
          access: permissions
            ? {
                serviceId: "service-1",
                ownerId: 1,
                isOwner: false,
                permissions,
              }
            : undefined,
          name: "Example",
          category: { key: category, name: category },
          installStatus,
          memoryMb: 512,
          cpuPercent: 50,
          diskMb: 1024,
        }}
        overview={<div>Existing installation actions</div>}
        actions={<button type="button">Header power actions</button>}
      />
    </QueryClientProvider>,
  );
};

describe("Service workspace variants", () => {
  it("replaces an empty overview with a console permission notice", () => {
    renderWorkspace("minecraft", "INSTALLED", ["service:view"]);
    expect(
      screen.getByText("services.access.consoleDenied.title"),
    ).toBeTruthy();
    expect(screen.queryByRole("log")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    for (const name of [
      "dashboard.workspace.tabs.players",
      "dashboard.workspace.tabs.worlds",
      "dashboard.workspace.tabs.minecraft-config",
    ])
      expect(
        screen.getByRole("button", { name }).getAttribute("aria-disabled"),
      ).toBe("true");
    expect(
      screen.queryByRole("textbox", {
        name: "services.workspace.console.input.label",
      }),
    ).toBeNull();
  });
  it.each([
    "discord_bot",
    "telegram_bot",
    "game_server",
    "minecraft",
    "teamspeak",
    "custom",
  ])(
    "opens the console overview for %s without a duplicate console tab",
    (category) => {
      renderWorkspace(category);
      expect(
        screen.getByRole("log", { name: "services.workspace.console.output" }),
      ).toBeTruthy();
      expect(
        screen.queryByRole("button", {
          name: "dashboard.workspace.tabs.console",
        }),
      ).toBeNull();
      expect(screen.getByText("Existing installation actions")).toBeTruthy();
      expect(
        screen
          .getByRole("button", { name: "dashboard.workspace.tabs.overview" })
          .getAttribute("aria-current"),
      ).toBe("page");
    },
  );
  it("remembers top navigation and resource visibility when the workspace remounts", async () => {
    const first = renderWorkspace("discord_bot");
    fireEvent.click(
      screen.getByRole("button", { name: "services.workspace.moreActions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "services.workspace.appearance.title",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "services.workspace.appearance.top" }),
    );
    fireEvent.click(
      screen.getByLabelText("services.workspace.appearance.showResources"),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.getByRole("navigation").getAttribute("data-orientation"),
    ).toBe("top");
    expect(screen.queryByRole("complementary")).toBeNull();
    first.unmount();
    renderWorkspace("telegram_bot");
    expect(
      screen.getByRole("navigation").getAttribute("data-orientation"),
    ).toBe("top");
    expect(screen.queryByRole("complementary")).toBeNull();
  });
  it("opens existing files and environment modules from navigation", () => {
    renderWorkspace("discord_bot");
    fireEvent.click(
      screen.getByRole("button", { name: "dashboard.workspace.tabs.files" }),
    );
    expect(screen.getByText("Project files editor")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "dashboard.workspace.tabs.environment",
      }),
    );
    expect(screen.queryByRole("log")).toBeTruthy();
  });
  it("keeps power controls in the service banner when switching modules", () => {
    renderWorkspace("discord_bot");
    const actions = screen.getByRole("button", {
      name: "Header power actions",
    });
    expect(actions.closest("header")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "dashboard.workspace.tabs.files" }),
    );
    expect(
      screen
        .getByRole("button", { name: "Header power actions" })
        .closest("header"),
    ).toBeTruthy();
  });
  it("shows future game modules as disabled only when advanced options are enabled", async () => {
    renderWorkspace("game_server");
    expect(
      screen.queryByRole("button", {
        name: /dashboard.workspace.tabs.players/,
      }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "services.workspace.moreActions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "services.workspace.appearance.title",
      }),
    );
    fireEvent.click(
      screen.getByLabelText("services.workspace.appearance.advanced"),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.workspace.navigationGroups.advanced",
      }),
    );
    expect(
      screen
        .getByRole("button", { name: /dashboard.workspace.tabs.players/ })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen.queryByRole("button", {
        name: /dashboard.workspace.tabs.channels/,
      }),
    ).toBeNull();
  });
  it("preserves installation actions and hides modules until installed", async () => {
    renderWorkspace("discord_bot", "DRAFT");
    expect(screen.getByText("Existing installation actions")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("log")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "services.workspace.moreActions" }),
    );
    expect(
      (
        await screen.findByRole("menuitem", {
          name: "services.configuration.action",
        })
      ).getAttribute("href"),
    ).toBe("/services/service-1/configuration");
  });
});
