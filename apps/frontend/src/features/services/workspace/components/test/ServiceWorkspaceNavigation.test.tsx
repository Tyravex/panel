// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ServiceWorkspaceNavigation } from "../ServiceWorkspaceNavigation";
import { workspaceProfiles } from "../../profiles/workspaceProfiles";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("groups Minecraft controls without duplicating software and supports collapsing", () => {
  const onSelect = vi.fn();
  render(
    <ServiceWorkspaceNavigation
      profile={workspaceProfiles.minecraft}
      section="overview"
      orientation="side"
      compact={false}
      advanced={false}
      onSelect={onSelect}
    />,
  );
  const group = screen.getByRole("button", {
    name: "services.workspace.navigationGroups.minecraft",
  });
  expect(group.getAttribute("aria-expanded")).toBe("true");
  expect(
    screen.getAllByRole("button", {
      name: "services.minecraftTools.versionTitle",
    }),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.workspace.tabs.worlds" }),
  );
  expect(onSelect).toHaveBeenCalledWith("worlds");
  fireEvent.click(group);
  expect(
    screen.queryByRole("button", { name: "dashboard.workspace.tabs.worlds" }),
  ).toBeNull();
});
it("opens top dropdowns and dismisses them with Escape", () => {
  render(
    <ServiceWorkspaceNavigation
      profile={workspaceProfiles.minecraft}
      section="overview"
      orientation="top"
      compact={false}
      advanced={false}
      onSelect={vi.fn()}
    />,
  );
  const group = screen.getByRole("button", {
    name: "services.workspace.navigationGroups.minecraft",
  });
  expect(group.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(group);
  const worlds = screen.getByRole("button", {
    name: "dashboard.workspace.tabs.worlds",
  });
  fireEvent.keyDown(worlds, { key: "Escape" });
  expect(group.getAttribute("aria-expanded")).toBe("false");
});

it.each(["side", "top"] as const)(
  "keeps denied %s menu items visible, focusable and inert",
  (orientation) => {
    const onSelect = vi.fn();
    render(
      <ServiceWorkspaceNavigation
        profile={workspaceProfiles.minecraft}
        section="overview"
        orientation={orientation}
        compact={false}
        advanced={false}
        allowed={(section) => section === "overview"}
        onSelect={onSelect}
      />,
    );
    if (orientation === "top")
      fireEvent.click(
        screen.getByRole("button", {
          name: "services.workspace.navigationGroups.data",
        }),
      );
    const files = screen.getByRole("button", {
      name: "dashboard.workspace.tabs.files",
    });
    expect(files.getAttribute("aria-disabled")).toBe("true");
    expect(files.getAttribute("title")).toBe("services.access.menuDenied");
    files.focus();
    expect(document.activeElement).toBe(files);
    fireEvent.click(files);
    expect(onSelect).not.toHaveBeenCalled();
  },
);
