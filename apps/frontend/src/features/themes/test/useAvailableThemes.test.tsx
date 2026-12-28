// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/app/providers/ThemeProvider";
import { ThemeSelector } from "../ThemeSelector";
import { colorKeys } from "../theme";
const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 42 }, sessionVersion: 0, isLoading: false }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});
it("shares one failed appearance request and stops polling/retries after a 401", async () => {
  const config = { headers: new AxiosHeaders() };
  const error = new AxiosError(
    "Unauthorized",
    "ERR_BAD_REQUEST",
    config,
    undefined,
    { status: 401, statusText: "Unauthorized", headers: {}, config, data: {} },
  );
  api.get.mockImplementation((path: string) =>
    path === "/themes/default"
      ? Promise.resolve({
          data: {
            tokens: {
              ...Object.fromEntries(colorKeys.map((key) => [key, "#7791ff"])),
              radius: 16,
            },
          },
        })
      : Promise.reject(error),
  );
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ThemeSelector />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(
    api.get.mock.calls.filter(([path]) => path === "/themes/available"),
  ).toHaveLength(1);
  vi.useFakeTimers();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120000);
  });
  expect(
    api.get.mock.calls.filter(([path]) => path === "/themes/available"),
  ).toHaveLength(1);
  client.clear();
});
