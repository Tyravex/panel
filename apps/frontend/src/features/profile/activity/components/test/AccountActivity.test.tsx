// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountActivity } from "../AccountActivity";
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "pl" } }),
}));
afterEach(cleanup);
it("sends bounded filters without choosing another account and resets pagination on filter changes", async () => {
  useAuthStore.setState({ user: { id: 42 } as never, sessionVersion: 1 });
  mocks.get.mockResolvedValue({ data: { items: [], hasMore: true } });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AccountActivity />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "common.next" })
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "common.next" }));
  await waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      "/user/security/activity",
      expect.objectContaining({ params: { days: 30, group: "all", page: 2 } }),
    ),
  );
  fireEvent.change(screen.getByLabelText("profile.account.activity.group"), {
    target: { value: "credentials" },
  });
  await waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      "/user/security/activity",
      expect.objectContaining({
        params: { days: 30, group: "credentials", page: 1 },
      }),
    ),
  );
});
