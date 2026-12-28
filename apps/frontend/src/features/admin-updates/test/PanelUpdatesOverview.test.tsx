// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEFAULT_PANEL_UPDATE_SETTINGS,
  type PanelReleaseStatus,
} from "@shared/types";
import pl from "@/shared/i18n/locales/pl/panelUpdates.json";
import { PanelUpdates } from "../PanelUpdates";

vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({
      user: { id: 1, permissions: ["settings:read", "settings:manage"] },
      sessionVersion: 0,
    }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key
        .split(".")
        .reduce<unknown>(
          (value, segment) =>
            value && typeof value === "object"
              ? (value as Record<string, unknown>)[segment]
              : undefined,
          pl,
        ) ?? key,
    i18n: { resolvedLanguage: "pl" },
  }),
}));
vi.mock("../hooks/usePanelUpdates", () => ({
  usePanelReleases: () => ({ data: release, isError: false }),
}));
vi.mock("../hooks/usePanelInstaller", () => ({
  usePanelInstaller: () => ({ data: { operations: [] } }),
}));
vi.mock("../components/UpdateSystemState", () => ({
  UpdateSystemState: () => <aside />,
}));
const release: PanelReleaseStatus = {
  current: {
    version: "1.0.0-rc.6",
    commit: null,
    channel: "prerelease",
    builtAt: null,
  },
  latest: {
    version: "1.0.0-rc.6",
    tag: "v1.0.0-rc.6",
    prerelease: true,
    publishedAt: "2026-12-16T21:28:37Z",
    url: "https://github.com/Tyravex/panel/releases/tag/v1.0.0-rc.6",
    notes: "## Poprawki\n\n- **Stabilność** panelu",
  },
  updateAvailable: false,
  checking: false,
  checkedAt: "2026-12-24T10:00:00Z",
  error: null,
  installation: "release",
  eligibility: "CURRENT",
  policy: DEFAULT_PANEL_UPDATE_SETTINGS,
};
afterEach(cleanup);

it("identifies the latest published release, formats its notes and omits the empty latest-deployment card", () => {
  render(
    <MemoryRouter>
      <PanelUpdates />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("heading", {
      name: pl.panelUpdates.workspace.states.current,
    }),
  ).toBeTruthy();
  expect(
    screen.getByText(pl.panelUpdates.workspace.stateHelp.current),
  ).toBeTruthy();
  expect(screen.getByText(pl.panelUpdates.latest)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Poprawki" })).toBeTruthy();
  expect(screen.getByRole("listitem").textContent).toBe("Stabilność panelu");
  expect(
    screen.queryByRole("heading", {
      name: pl.panelUpdates.workspace.lastDeployment,
    }),
  ).toBeNull();
  expect(screen.queryByText(pl.panelUpdates.installer.empty)).toBeNull();
});
