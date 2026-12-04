// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { MinecraftPlayers } from "../players/MinecraftPlayers";
import { MinecraftWorlds } from "../worlds/MinecraftWorlds";
import { MinecraftDiagnostics } from "../diagnostics/MinecraftDiagnostics";
import { MinecraftPresentation } from "../presentation/MinecraftPresentation";
import { ServiceAccessContext } from "../../../access/ServiceAccessContext";
import type {
  MinecraftToolsAvailability,
  ServicePermission,
} from "@shared/types";

const mock = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("../hooks/useMinecraftTools", () => ({ useMinecraftRead: mock.read }));
vi.mock("../hooks/useMinecraftAction", () => ({
  useMinecraftAction: () => ({
    mutate: mock.write,
    mutateAsync: mock.write,
    isPending: false,
  }),
}));
vi.mock("../configuration/MinecraftConfiguration", () => ({
  MinecraftConfiguration: () => <div>MOTD configuration</div>,
}));
vi.mock("../presentation/MinecraftIconGallery", () => ({
  MinecraftIconGallery: () => <div>Icon picker</div>,
}));

const availability: MinecraftToolsAvailability = {
  serviceId: "s",
  serviceName: "Minecraft",
  installed: true,
  agentReady: true,
  canManage: false,
  canModerate: false,
  canOp: false,
  canDeleteWorld: false,
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.read.mockReturnValue({
    data: {
      revision: "a".repeat(64),
      live: true,
      players: [{ name: "Alex", uuid: null, online: true }],
      worlds: [
        {
          name: "world",
          active: true,
          bytes: 10,
          generated: true,
          dimensions: [],
        },
      ],
      contentBase64: "server-icon",
      lastOperation: {
        id: "operation",
        operation: "minecraft.config.save",
        status: "COMPLETED",
      },
    },
  });
});
afterEach(cleanup);
function show(
  element: ReactNode,
  permissions: ServicePermission[] = ["service:view"],
) {
  return renderWithUnsavedChanges(
    <ServiceAccessContext.Provider
      value={{
        id: "s",
        name: "Minecraft",
        access: { serviceId: "s", ownerId: 7, isOwner: false, permissions },
      }}
    >
      {element}
    </ServiceAccessContext.Provider>,
  );
}
it("keeps player lists and filters while hiding empty action forms", () => {
  show(<MinecraftPlayers id="s" admin={false} availability={availability} />, [
    "service:view",
    "service:minecraft:players:view",
  ]);
  expect(screen.getByText("Alex")).toBeTruthy();
  expect(
    screen.getByLabelText("services.minecraftTools.playerFilter"),
  ).toBeTruthy();
  expect(
    screen.queryByLabelText("services.minecraftTools.playerName"),
  ).toBeNull();
  expect(screen.queryByText("services.minecraftTools.selectPlayer")).toBeNull();
  expect(mock.write).not.toHaveBeenCalled();
});
it("keeps the world list while hiding create/import and all mutation controls", () => {
  show(
    <MinecraftWorlds
      id="s"
      admin={false}
      availability={availability}
      stopped
    />,
    ["service:view", "service:minecraft:worlds:view"],
  );
  expect(screen.getByText("world")).toBeTruthy();
  expect(
    screen.queryByLabelText("services.minecraftTools.worldName"),
  ).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
it("does not request configuration or show control edits to diagnostics-only readers", () => {
  show(
    <MinecraftDiagnostics
      id="s"
      admin={false}
      availability={availability}
      stopped
    />,
    ["service:view", "service:minecraft:diagnostics:view"],
  );
  expect(mock.read).toHaveBeenCalledWith("s", "config", false, false);
  expect(screen.queryByRole("button")).toBeNull();
  expect(
    screen.getByText("services.minecraftTools.lastOperation"),
  ).toBeTruthy();
});
it("shows the assigned icon without upload controls or unauthorized MOTD", () => {
  show(
    <MinecraftPresentation id="s" admin={false} canManage={false} stopped />,
    ["service:view", "service:appearance:view"],
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByText("Icon picker")).toBeNull();
  expect(screen.queryByText("MOTD configuration")).toBeNull();
});
