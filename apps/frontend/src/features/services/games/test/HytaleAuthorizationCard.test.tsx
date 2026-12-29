// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HytaleAuthorizationCard } from "../components/HytaleAuthorizationCard";

const api = vi.hoisted(() => ({
  authorization: vi.fn(),
  begin: vi.fn(),
  disconnect: vi.fn(),
  selectProfile: vi.fn(),
  poll: vi.fn(),
}));
vi.mock("../api/gameConfigurationApi", () => ({ gameConfigurationApi: api }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 1 } }),
}));
let client: QueryClient;
beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.authorization.mockResolvedValue([
    { purpose: "download", connected: false },
    { purpose: "server", connected: false },
  ]);
  api.begin.mockResolvedValue({});
  api.selectProfile.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  client.clear();
});
const open = (disabled = false) =>
  render(
    <QueryClientProvider client={client}>
      <HytaleAuthorizationCard
        serviceId="test-service"
        disabled={disabled}
        onSaved={async () => {}}
      />
    </QueryClientProvider>,
  );

describe("Hytale browser authorization", () => {
  it("starts only the selected authorization purpose", async () => {
    open();
    const buttons = await screen.findAllByRole("button", {
      name: "services.games.hytale.connect",
    });
    fireEvent.click(buttons[0]);
    await waitFor(() =>
      expect(api.begin).toHaveBeenCalledWith("test-service", "download"),
    );
    expect(api.begin).toHaveBeenCalledTimes(1);
  });
  it("displays the browser code and provider link without a Hytale password field", async () => {
    api.authorization.mockResolvedValue([
      {
        purpose: "download",
        connected: false,
        pending: {
          userCode: "TEST-CODE",
          verificationUri: "https://accounts.hytale.com/device",
          expiresAt: new Date(Date.now() + 300000).toISOString(),
          intervalSeconds: 30,
        },
      },
    ]);
    const view = open();
    expect(await screen.findByText("TEST-CODE")).toBeTruthy();
    expect((screen.getByRole("link") as HTMLAnchorElement).href).toBe(
      "https://accounts.hytale.com/device",
    );
    expect(view.container.querySelector("input[type=password]")).toBeNull();
    view.unmount();
    expect(api.poll).not.toHaveBeenCalled();
  });
  it("lets the owner explicitly select a returned profile", async () => {
    api.authorization.mockResolvedValue([
      {
        purpose: "server",
        connected: false,
        profiles: [{ uuid: "profile-1", username: "Owner" }],
      },
    ]);
    open();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "services.games.hytale.selectProfile",
      }),
    );
    await waitFor(() =>
      expect(api.selectProfile).toHaveBeenCalledWith(
        "test-service",
        "profile-1",
      ),
    );
  });
  it("disables authorization changes during an active operation", async () => {
    open(true);
    const buttons = await screen.findAllByRole("button", {
      name: "services.games.hytale.connect",
    });
    for (const button of buttons)
      expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(api.begin).not.toHaveBeenCalled();
  });
});
