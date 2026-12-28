// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServiceArtworkPicker } from "../ServiceArtworkPicker";
const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({
  api: { ...api, defaults: { baseURL: "http://localhost:3000" } },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 42 }, sessionVersion: 0 }),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("previews a user selection without saving until explicitly requested", async () => {
  const choice = {
    id: "art-1",
    name: "Blue artwork",
    bannerAssetId: null,
    iconAssetId: null,
  };
  api.get.mockResolvedValue({
    data: { choices: [choice], selectedChoiceId: null, effective: choice },
  });
  api.patch.mockResolvedValue({ data: {} });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ServiceArtworkPicker serviceId="owned" />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Blue artwork" })).toBeTruthy(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Blue artwork" }));
  expect(api.patch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "appearance.save" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/services/owned/artwork", {
      choiceId: "art-1",
    }),
  );
});
