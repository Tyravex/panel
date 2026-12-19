// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { MinecraftExtensionPlan } from "@shared/types";
import { ExtensionPlanPanel } from "../components/ExtensionPlanPanel";
import { ModpackRequirements } from "../components/ModpackRequirements";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("disables a plan when its real expiry passes without another request", () => {
  vi.useFakeTimers();
  const plan: MinecraftExtensionPlan = {
    id: "p",
    expiresAt: new Date(Date.now() + 1000).toISOString(),
    revision: "a".repeat(64),
    engine: "fabric",
    gameVersion: "1.21.1",
    files: [],
    remove: [],
    bytes: 0,
    backupRequired: true,
  };
  render(
    <ExtensionPlanPanel
      plan={plan}
      running={false}
      busy={false}
      onApply={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  const button = screen.getByText(
    "services.minecraftExtensions.install",
  ) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  act(() => vi.advanceTimersByTime(1001));
  expect(button.disabled).toBe(true);
});
it("links only validated pack requirements to a separately confirmed version form", () => {
  const error = {
    response: {
      data: {
        message: "MC_MODPACK_LOADER_VERSION_REQUIRED",
        requirements: {
          engine: "fabric",
          gameVersion: "1.21.1",
          loaderVersion: "0.16.0",
        },
      },
    },
  };
  const mounted = render(
    <MemoryRouter>
      <ModpackRequirements error={error} id="s" admin={false} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "/services/s/version/change?engine=fabric&gameVersion=1.21.1&engineVersion=0.16.0",
  );
  mounted.rerender(
    <MemoryRouter>
      <ModpackRequirements
        error={{
          response: {
            data: {
              ...error.response.data,
              requirements: {
                ...error.response.data.requirements,
                loaderVersion: "../../unsafe",
              },
            },
          },
        }}
        id="s"
        admin={false}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByRole("link")).toBeNull();
});
