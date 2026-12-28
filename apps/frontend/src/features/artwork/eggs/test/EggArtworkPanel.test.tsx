// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { EggArtworkPanel } from "../EggArtworkPanel";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  permissions: ["egg:read"] as string[],
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, defaults: { baseURL: "http://localhost:3000" } },
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      user: { id: 7, permissions: mocks.permissions },
      sessionVersion: 0,
    }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
function mount() {
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <EggArtworkPanel eggId="egg-1" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("shows import availability without granting write access to an Egg reader", async () => {
  mocks.get.mockResolvedValue({
    data: { declared: true, canImport: true, choices: [] },
  });
  mocks.permissions = ["egg:read"];
  mount();
  expect(
    (
      await screen.findByRole("button", { name: "appearance.eggArtworkImport" })
    ).hasAttribute("disabled"),
  ).toBe(true);
});
it("links an administrator to the selected Egg assignment", async () => {
  mocks.get.mockResolvedValue({
    data: { declared: false, canImport: false, choices: [] },
  });
  mocks.permissions = ["egg:read", "settings:read", "settings:manage"];
  mount();
  expect(
    (
      await screen.findByRole("link", { name: "appearance.eggArtworkManage" })
    ).getAttribute("href"),
  ).toBe("/admin/artwork?eggId=egg-1");
  expect(screen.getByText("appearance.eggArtworkNoManifest")).toBeTruthy();
});
