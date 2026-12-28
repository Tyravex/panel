// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { FavoriteServices } from "@/widgets/sidebar/components/FavoriteServices";
import { useServiceFavorites } from "../../favorites/model/serviceFavorites.store";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (selector: (state: { user: { id: number } }) => unknown) =>
    selector({ user: { id: 7 } }),
}));
vi.mock("../../api/services.api", () => ({
  getUserServices: () =>
    Promise.resolve([
      {
        id: "mc",
        name: "Minecraft",
        installStatus: "INSTALLED",
        category: { key: "server" },
        egg: { key: "tyravex.minecraft.java.vanilla" },
      },
    ]),
}));
vi.mock("@/features/artwork/hooks/useServiceCardsArtwork", () => ({
  useServiceCardsArtwork: () => ({ data: {} }),
}));
vi.mock("../../dashboard/hooks/useServiceCardMetrics", () => ({
  useServiceCardMetrics: () => ({
    data: [
      {
        serviceId: "mc",
        minecraft: { icon: { contentBase64: "iVBORw0KGgoFixture" } },
      },
    ],
  }),
}));
vi.mock("../../workspace/components/BotAvatar", () => ({
  BotAvatar: () => null,
}));
vi.mock("../../minecraft/tools/presentation/MinecraftHeaderIcon", () => ({
  MinecraftHeaderIcon: () => null,
}));
afterEach(cleanup);
describe("Favorite service identity", () => {
  it("renders the Minecraft server icon from the shared batch instead of a category placeholder", async () => {
    useServiceFavorites.setState({ byUser: { 7: ["mc"] } });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const result = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <FavoriteServices />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const link = await screen.findByRole("link", { name: "Minecraft" });
    expect(link.querySelector("img")?.getAttribute("src")).toBe(
      "data:image/png;base64,iVBORw0KGgoFixture",
    );
    result.unmount();
    client.clear();
  });
});
