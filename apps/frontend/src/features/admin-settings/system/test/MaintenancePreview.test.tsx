// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { MaintenancePreview } from "../components/MaintenancePreview";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
afterEach(cleanup);
it("updates the draft preview and switches PL/EN without rendering message HTML", () => {
  const value = {
    ...DEFAULT_CONFIGURATION.maintenance,
    mode: "banner" as const,
    messageEn: "<img src=x onerror=alert(1)>",
    messagePl: "Przerwa techniczna",
  };
  const view = render(<MaintenancePreview value={value} />);
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
  expect(view.container.querySelector("img")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "PL" }));
  expect(screen.getByText("Przerwa techniczna")).toBeTruthy();
  view.rerender(
    <MaintenancePreview value={{ ...value, messagePl: "Nowa treść" }} />,
  );
  expect(screen.getByText("Nowa treść")).toBeTruthy();
  expect(screen.getByText("adminSettings.workspace.previewOnly")).toBeTruthy();
});
it("shows the configured schedule rather than claiming maintenance is already active", () => {
  render(
    <MaintenancePreview
      value={{
        ...DEFAULT_CONFIGURATION.maintenance,
        mode: "restricted",
        startsAt: "2099-01-01T10:00:00Z",
        endsAt: "2099-01-01T11:00:00Z",
      }}
    />,
  );
  expect(
    screen.getByText("adminSettings.overview.maintenance.scheduled"),
  ).toBeTruthy();
  expect(
    screen.getByText("adminSettings.workspace.emptyMaintenanceMessage"),
  ).toBeTruthy();
});
