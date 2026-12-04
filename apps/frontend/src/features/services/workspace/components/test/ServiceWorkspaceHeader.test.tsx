// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ServiceWorkspaceHeader } from "../ServiceWorkspaceHeader";
import { resolveWorkspaceProfile } from "../../profiles/workspaceProfiles";
import { defaultWorkspacePreferences } from "../../preferences/useWorkspacePreferences";
import type { ServiceSoftwareIdentity } from "@shared/types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/features/artwork/hooks/useServiceArtwork", () => ({
  useServiceArtwork: () => ({
    data: { effective: { bannerAssetId: "banner" } },
  }),
}));
vi.mock("@/features/artwork/preview/ArtworkBackdrop", () => ({
  ArtworkBackdrop: ({ assetId }: { assetId?: string }) => (
    <div data-testid="artwork">{assetId}</div>
  ),
}));
vi.mock("../BotAvatar", () => ({
  BotAvatar: ({ running }: { running: boolean }) => (
    <span data-testid="bot-avatar" data-running={running} />
  ),
}));
vi.mock("../../../minecraft/tools/presentation/MinecraftHeaderIcon", () => ({ MinecraftHeaderIcon: () => null }));

beforeEach(() => {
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
  vi.unstubAllGlobals();
});

function header(
  category: string,
  installStatus = "INSTALLED",
  identity?: ServiceSoftwareIdentity,
) {
  return render(
    <MemoryRouter>
      <ServiceWorkspaceHeader
        service={{
          id: "example",
          name: "Example service",
          category: { key: category, name: category },
          installStatus,
          connectionAddress: "127.0.0.1:25565",
          egg: { key: "egg", name: "Runtime Egg", version: "1.0.0" },
        }}
        profile={resolveWorkspaceProfile(category)}
        preferences={defaultWorkspacePreferences}
        onChange={vi.fn()}
        onReset={vi.fn()}
        runtimeRunning
        identity={identity}
      />
    </MemoryRouter>,
  );
}

it.each([
  "minecraft",
  "discord_bot",
  "telegram_bot",
  "game_server",
  "teamspeak",
  "custom",
])(
  "keeps identity/artwork/address and removes redundant header details for %s",
  (category) => {
    const view = header(category);
    expect(
      screen.getByRole("heading", { name: "Example service" }),
    ).toBeTruthy();
    expect(screen.getByTestId("artwork").textContent).toBe("banner");
    expect(screen.getByText("127.0.0.1:25565")).toBeTruthy();
    expect(screen.getByRole("button", { name: "domains.copy" })).toBeTruthy();
    expect(screen.getByText("services.power.states.running")).toBeTruthy();
    expect(
      screen.queryByText("services.status.installationStates.INSTALLED"),
    ).toBeNull();
    expect(view.container.querySelector("header")?.textContent).not.toContain(
      ".description",
    );
    expect(
      screen.queryByRole("link", { name: "services.configuration.action" }),
    ).toBeNull();
    if (["discord_bot", "telegram_bot"].includes(category))
      expect(
        screen.getByTestId("bot-avatar").getAttribute("data-running"),
      ).toBe("true");
  },
);

it("shows the Minecraft engine and version once without Java/Egg duplication", () => {
  header("minecraft", "INSTALLED", {
    family: "minecraft",
    engine: "vanilla",
    gameVersion: "26.2",
    javaMajor: 25,
    management: "MANAGED",
    detection: "CONFIGURED",
  });
  expect(screen.getAllByText("Vanilla · 26.2")).toHaveLength(1);
  expect(screen.queryByText(/Java 25/)).toBeNull();
  expect(screen.queryByText("Runtime Egg")).toBeNull();
});

it("keeps the Egg name for generic software rather than showing an internal family key", () => {
  header("teamspeak", "INSTALLED", {
    family: "other",
    engine: "other",
    management: "MANAGED",
    detection: "CONFIGURED",
  });
  expect(screen.getByText("Runtime Egg")).toBeTruthy();
  expect(screen.queryByText("other")).toBeNull();
});

it("does not attach a configured version to a different detected engine", () => {
  header("minecraft", "INSTALLED", {
    family: "minecraft",
    engine: "vanilla",
    gameVersion: "26.2",
    detectedEngine: "paper",
    management: "CUSTOM",
    detection: "DETECTED",
  });
  expect(screen.getByText("Paper")).toBeTruthy();
  expect(screen.queryByText(/26\.2/)).toBeNull();
});

it("keeps failed installation visible", () => {
  header("minecraft", "FAILED");
  expect(
    screen.getByText("services.status.installationStates.FAILED"),
  ).toBeTruthy();
  expect(screen.queryByText("services.power.states.running")).toBeNull();
});

it("exposes secondary navigation in an accessible menu and opens/closes appearance", async () => {
  header("discord_bot");
  const trigger = screen.getByRole("button", {
    name: "services.workspace.moreActions",
  });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const configuration = await screen.findByRole("menuitem", {
    name: "services.configuration.action",
  });
  expect(configuration.getAttribute("href")).toBe(
    "/services/example/configuration",
  );
  expect(
    screen
      .getByRole("menuitem", { name: "domains.title" })
      .getAttribute("href"),
  ).toBe("/services/example/domains");
  expect(
    screen
      .getByRole("menuitem", { name: "services.software.title" })
      .getAttribute("href"),
  ).toBe("/services/example/software");
  fireEvent.click(
    screen.getByRole("menuitem", {
      name: "services.workspace.appearance.title",
    }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "services.workspace.appearance.title",
  });
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
