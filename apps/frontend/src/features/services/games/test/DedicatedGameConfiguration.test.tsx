// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { DedicatedGameConfiguration } from "../components/DedicatedGameConfiguration";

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
vi.mock("../components/HytaleAuthorizationCard", () => ({
  HytaleAuthorizationCard: () => <div>owner-hytale-authorization</div>,
}));
let client: QueryClient;
const values = {
  SDTD_SERVER_NAME: "Friends",
  SDTD_GAME_NAME: "save",
  SDTD_WORLD: "Navezgane",
  SDTD_MAX_PLAYERS: "8",
  SDTD_BRANCH: "public",
  SDTD_PLATFORM: "epic",
};
beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.configuration.mockResolvedValue({
    values,
    passwordConfigured: true,
    isOwner: true,
    canManage: true,
  });
  mocks.save.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  client.clear();
});
const open = (hytale = false) =>
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <DedicatedGameConfiguration
        serviceId="s1"
        name="Test"
        hytale={hytale}
        disabled={false}
        onSaved={async () => {}}
      />
    </QueryClientProvider>,
  );
describe("Dedicated game settings", () => {
  it("keeps Epic enabled by default and warns before an explicit Steam-only selection", async () => {
    open();
    const select = await screen.findByLabelText(
      /services.games.fields.SDTD_PLATFORM/,
    );
    expect((select as HTMLSelectElement).value).toBe("epic");
    fireEvent.change(select, { target: { value: "steam-only" } });
    expect(
      screen.getByText("services.games.sevenDays.steamOnlyWarning"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", {
        SDTD_PLATFORM: "steam-only",
      }),
    );
  });
  it("loads ordinary values without prefilling a password and saves only the edited value", async () => {
    open();
    const input = await screen.findByLabelText(
      /services.games.fields.SDTD_SERVER_NAME/,
    );
    expect((input as HTMLInputElement).value).toBe("Friends");
    const password = screen.getByLabelText(
      /services.games.fields.SDTD_PASSWORD/,
    ) as HTMLInputElement;
    expect(password.value).toBe("");
    expect(password.type).toBe("password");
    fireEvent.change(input, { target: { value: "New name" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", {
        SDTD_SERVER_NAME: "New name",
      }),
    );
  });
  it("requires a separate action to remove a saved password", async () => {
    open();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "services.games.clearPassword",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith("s1", { SDTD_PASSWORD: null }),
    );
  });
  it("keeps view-only members out of account authorization and disables writes", async () => {
    mocks.configuration.mockResolvedValue({
      values: { HYTALE_PATCHLINE: "release" },
      passwordConfigured: false,
      isOwner: false,
      canManage: false,
    });
    open(true);
    await screen.findByText("services.games.hytale.ownerOnly");
    expect(screen.queryByText("owner-hytale-authorization")).toBeNull();
    expect((screen.getByRole("combobox") as HTMLSelectElement).disabled).toBe(
      true,
    );
  });
});
