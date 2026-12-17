// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCreateServiceInstallJob } from "../useCreateServiceInstallJob";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  navigate: vi.fn(),
  loading: vi.fn(() => "installation-notice"),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/features/services/api/services.api", () => ({
  createServiceInstallJob: mocks.create,
}));
vi.mock("@/shared/ui/toast", () => ({ toast: mocks }));
vi.mock("@/shared/store/user", () => ({
  useUser: (select: (state: { user: { id: number } }) => unknown) =>
    select({ user: { id: 7 } }),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

function setup() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  client.setQueryData(["user-service", 7, "service-one"], {
    name: "Discord Test",
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return {
    client,
    ...renderHook(() => useCreateServiceInstallJob("service-one"), { wrapper }),
  };
}

it("keeps an accepted installation successful when refreshing cache fails and updates the loading toast", async () => {
  mocks.create.mockResolvedValue({ id: "job-one" });
  const { client, result } = setup();
  vi.spyOn(client, "invalidateQueries").mockRejectedValue(
    new Error("Refresh failed"),
  );
  await act(() => result.current.mutateAsync());
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(mocks.error).not.toHaveBeenCalled();
  expect(mocks.success).toHaveBeenCalledWith(
    "services.installation.notifications.requested.title",
    expect.objectContaining({
      id: "installation-notice",
      context: { id: "service-one", name: "Discord Test" },
    }),
  );
  mocks.success.mock.calls[0][1].action.onClick();
  expect(mocks.navigate).toHaveBeenCalledWith("/services/service-one");
});

it("identifies a conflicting request as a warning and refreshes the active job", async () => {
  mocks.create.mockRejectedValue({ response: { status: 409 } });
  const { client, result } = setup();
  const refresh = vi
    .spyOn(client, "invalidateQueries")
    .mockResolvedValue(undefined);
  await act(async () => {
    try {
      await result.current.mutateAsync();
    } catch {
      /* The mutation exposes this conflict inline as well. */
    }
  });
  expect(mocks.warning).toHaveBeenCalledWith(
    "services.installation.notifications.alreadyRequested.title",
    expect.objectContaining({ id: "installation-notice" }),
  );
  expect(mocks.error).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalledWith({
    queryKey: ["active-service-install-job", 7, "service-one"],
  });
});
