// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MinecraftPlayerCount } from "../components/MinecraftPlayerCount";
import { ServiceResourceSidebar } from "../../../workspace/components/ServiceResourceSidebar";
const mock = vi.hoisted(() => ({
  query: {
    isSuccess: true,
    isError: false,
    data: {
      online: 3 as number | null,
      max: 20,
      state: "online",
      measuredAt: new Date().toISOString(),
    },
  },
  fresh: true,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "pl" } }),
}));
vi.mock("../hooks/useMinecraftTools", () => ({
  useMinecraftRead: () => mock.query,
}));
vi.mock("../../../workspace/hooks/useRuntimeFreshness", () => ({
  useRuntimeFreshness: () => mock.fresh,
}));
afterEach(() => {
  cleanup();
  mock.query.isError = false;
  mock.query.data.online = 3;
  mock.query.data.state = "online";
  mock.fresh = true;
});
it("places the player counter before RAM and displays verified counts", () => {
  render(
    <ServiceResourceSidebar
      limits={{ memoryMb: 2048, cpuPercent: 100, diskMb: 4096 }}
      compact={false}
      leading={<MinecraftPlayerCount id="s" enabled compact={false} />}
    />,
  );
  const count = screen.getByRole("region", {
    name: "services.minecraftTools.playerCount",
  });
  const ram = screen.getByText("services.workspace.resources.memory");
  expect(
    count.compareDocumentPosition(ram) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(count.textContent).toContain("3");
});
it.each(["error", "stale", "unknown"])(
  "does not invent zero players for %s data",
  (kind) => {
    if (kind === "error") mock.query.isError = true;
    else if (kind === "stale") mock.fresh = false;
    else {
      mock.query.data.state = "unavailable";
      mock.query.data.online = null;
    }
    render(<MinecraftPlayerCount id="s" enabled compact={false} />);
    expect(screen.getByText("—")).toBeTruthy();
    expect(
      screen.getByText("services.minecraftTools.status.unavailable"),
    ).toBeTruthy();
  },
);
it("shows a verified stopped server as zero players", () => {
  mock.query.data.state = "stopped";
  mock.query.data.online = 0;
  render(<MinecraftPlayerCount id="s" enabled compact={false} />);
  expect(screen.getByText("0")).toBeTruthy();
});
