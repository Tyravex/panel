// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { steamGameRecipe } from "@shared/types";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { ReviewedGameConfiguration } from "../components/ReviewedGameConfiguration";

const mocks = vi.hoisted(() => ({ configuration: vi.fn(), save: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 1 } }),
}));
vi.mock("../api/gameConfigurationApi", () => ({
  gameConfigurationApi: { configuration: mocks.configuration },
}));
vi.mock("../../api/serviceEnvironmentApi", () => ({
  ownerServiceEnvironmentApi: { save: mocks.save },
}));
let client: QueryClient;
beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.configuration.mockResolvedValue({
    values: { SERVER_NAME: "Friends" },
    passwordConfigured: false,
    isOwner: true,
    canManage: true,
  });
  mocks.save.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  client.clear();
});
const open = (key = "tyravex.americasarmy.provinggrounds") =>
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ReviewedGameConfiguration
        serviceId="s1"
        recipe={steamGameRecipe(key)!}
        disabled={false}
        onSaved={async () => {}}
      />
    </QueryClientProvider>,
  );
describe("Native Steam game configuration", () => {
  it("keeps the Klei token hidden and clears only its declared secret", async () => {
    mocks.configuration.mockResolvedValue({
      values: { SERVER_NAME: "Friends", MAX_PLAYERS: "6", LAN_ONLY: "true" },
      passwordConfigured: true,
      secretPresence: { CLUSTER_TOKEN: true },
      isOwner: true,
      canManage: true,
    });
    open("tyravex.dontstarvetogether.vanilla");
    const token = (await screen.findByLabelText(
      "services.steamGames.fields.CLUSTER_TOKEN",
    )) as HTMLInputElement;
    expect(token.type).toBe("password");
    expect(token.value).toBe("");
    fireEvent.click(
      screen.getByRole("button", { name: "services.steamGames.clearSecret" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", { CLUSTER_TOKEN: null }),
    );
  });
  it("keeps stored passwords hidden and clears them only after an explicit action", async () => {
    mocks.configuration.mockResolvedValue({
      values: { SERVER_NAME: "Friends", MAX_PLAYERS: "16" },
      passwordConfigured: true,
      isOwner: true,
      canManage: true,
    });
    open("tyravex.barotrauma.vanilla");
    const password = (await screen.findByLabelText(
      "services.games.fields.SDTD_PASSWORD",
    )) as HTMLInputElement;
    expect(password.type).toBe("password");
    expect(password.value).toBe("");
    fireEvent.click(
      screen.getByRole("button", { name: "services.steamGames.clearSecret" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", { SERVER_PASSWORD: null }),
    );
  });
  it("loads the server name and sends only the edited value without any port fields", async () => {
    open();
    const input = await screen.findByLabelText(
      "services.steamGames.fields.SERVER_NAME",
    );
    expect((input as HTMLInputElement).value).toBe("Friends");
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    fireEvent.change(input, { target: { value: "New name" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", {
        SERVER_NAME: "New name",
      }),
    );
  });
  it("keeps view-only members from modifying the configuration", async () => {
    mocks.configuration.mockResolvedValue({
      values: { SERVER_NAME: "Friends" },
      passwordConfigured: false,
      isOwner: false,
      canManage: false,
    });
    open();
    const input = (await screen.findByLabelText(
      "services.steamGames.fields.SERVER_NAME",
    )) as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "common.save" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
