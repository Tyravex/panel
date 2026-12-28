// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NodeServices } from "../NodeServices";
import { api } from "@/shared/api/client";

const state = vi.hoisted(() => ({
  user: { id: 1, permissions: ["service:read:any"] },
  sessionVersion: 0,
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (selector: (value: typeof state) => unknown) => selector(state),
}));
vi.mock("@/shared/api/client", () => ({ api: { get: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user.permissions = ["service:read:any"];
});
function show() {
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <NodeServices nodeId="node" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
const response = {
  total: 1,
  page: 1,
  pageSize: 20,
  items: [
    {
      id: "service",
      name: "Survival",
      egg: null,
      installStatus: "INSTALLED",
      connectionAddress: "localhost:25565",
      ports: [{ port: 25565, protocol: "tcp", primary: true }],
    },
  ],
};
it("does not fetch service data without service read permission", () => {
  state.user.permissions = [];
  show();
  expect(screen.getByText("adminNodes.services.noPermission")).toBeTruthy();
  expect(api.get).not.toHaveBeenCalled();
});
it("renders the assigned service and installation state without claiming its process is online", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: response });
  show();
  expect(
    (await screen.findByRole("link", { name: "Survival" })).getAttribute(
      "href",
    ),
  ).toBe("/admin/services/service");
  expect(
    screen.getByRole("cell", { name: "adminNodes.services.status.INSTALLED" }),
  ).toBeTruthy();
  expect(screen.getByText("localhost:25565")).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith(
    "/nodes/node/services",
    expect.objectContaining({ params: { page: 1 } }),
  );
});
it("passes a server-side status filter and resets pagination", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: response });
  show();
  await screen.findByRole("link", { name: "Survival" });
  fireEvent.change(screen.getByLabelText("adminNodes.services.installStatus"), {
    target: { value: "FAILED" },
  });
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      "/nodes/node/services",
      expect.objectContaining({ params: { page: 1, status: "FAILED" } }),
    ),
  );
});
it("shows a recoverable error rather than an empty success state", async () => {
  vi.mocked(api.get).mockRejectedValue(new Error("unavailable"));
  show();
  expect((await screen.findByRole("alert")).textContent).toBe(
    "adminNodes.services.loadError",
  );
  expect(screen.queryByText("adminNodes.services.empty")).toBeNull();
});
