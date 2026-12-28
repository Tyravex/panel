// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import type { ServiceSummary, ServiceCardMetrics } from "@shared/types";
import { ServiceCard } from "../components/ServiceCard";
import { FavoriteServices } from "@/widgets/sidebar/components/FavoriteServices";
import { useServiceFavorites } from "../../favorites/model/serviceFavorites.store";
import { servicePresentationApi } from "../../presentation/api/servicePresentation.api";

const mocks = vi.hoisted(() => ({ description: vi.fn(), services: vi.fn() }));
vi.mock("@/features/artwork/hooks/useServiceCardsArtwork", () => ({
  useServiceCardsArtwork: () => ({ data: {} }),
}));
vi.mock("../hooks/useServiceCardMetrics", () => ({
  useServiceCardMetrics: () => ({ data: [] }),
}));
vi.mock("../../identity/ServiceIdentityIcon", () => ({
  ServiceIdentityIcon: () => null,
}));
vi.mock("@/features/services/api/services.api", () => ({
  getUserServices: mocks.services,
}));
vi.mock("../api/serviceDashboard.api", () => ({
  serviceDashboardApi: { description: mocks.description },
}));
vi.mock("@/features/artwork/ServiceCardArtwork", () => ({
  ServiceCardArtwork: () => null,
}));
vi.mock("../components/ServiceCardIcon", () => ({
  ServiceCardIcon: () => null,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const service: ServiceSummary & { updatedAt: string } = {
  id: "minecraft",
  name: "Community",
  userId: 7,
  categoryId: "game",
  category: { key: "minecraft", name: "Servers" },
  description: null,
  connectionAddress: "localhost:25565",
  installStatus: "INSTALLED",
  memoryMb: 2048,
  cpuPercent: 100,
  diskMb: 4096,
  egg: null,
  createdAt: "",
  updatedAt: "2026-11-29T10:00:00.000Z",
};
const clients: QueryClient[] = [];

it("keeps protected details hidden for a basic viewer even when stale data is present", () => {
  const client = new QueryClient();
  clients.push(client);
  const restricted: ServiceSummary = {
    ...service,
    description: "private description",
    connectionAddress: "private.example.com:25565",
    isMinecraft: true,
    access: {
      serviceId: service.id,
      ownerId: 1,
      isOwner: false,
      permissions: ["service:view"],
    },
  };
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ServiceCard service={restricted} />
    </QueryClientProvider>,
  );
  expect(screen.queryByText("private description")).toBeNull();
  expect(screen.queryByText("private.example.com:25565")).toBeNull();
  expect(screen.queryByText("dashboard.cards.addDescription")).toBeNull();
  expect(screen.queryByText("services.workspace.resources.memory")).toBeNull();
  expect(screen.queryByText("services.workspace.resources.cpu")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "dashboard.cards.actions" }),
  ).toBeNull();
});
beforeEach(() => {
  mocks.services.mockResolvedValue([service]);
  useServiceFavorites.setState({ byUser: {} });
  vi.clearAllMocks();
  useAuthStore.setState({ user: { id: 7 } as User });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  mocks.description.mockResolvedValue({
    id: service.id,
    description: "New community",
    updatedAt: "2026-11-29T11:00:00.000Z",
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  useAuthStore.setState({ user: null });
  vi.unstubAllGlobals();
});
function show(metrics?: ServiceCardMetrics, sidebar = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  client.setQueryData(["user-services", 7], [service]);
  function Card() {
    const query = useQuery<ServiceSummary[]>({
      queryKey: ["user-services", 7],
      enabled: false,
    });
    return <ServiceCard service={query.data![0]} metrics={metrics} />;
  }
  return renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <Card />
      {sidebar && <FavoriteServices />}
    </QueryClientProvider>,
  );
}
const reading = (
  online: number,
  state: "online" | "stopped" = "online",
): ServiceCardMetrics => ({
  serviceId: service.id,
  availability: "available",
  running: state === "online",
  memoryBytes: 64,
  cpuPercent: 0,
  diskBytes: 64,
  measuredAt: new Date().toISOString(),
  minecraft: {
    players: { state, online, max: 20, measuredAt: new Date().toISOString() },
    icon: null,
  },
});

it("renders measured player count and translated type without the Ready installation badge", () => {
  show(reading(3));
  expect(screen.getByText("3 / 20")).toBeTruthy();
  expect(screen.getByText("dashboard.cards.minecraftJava")).toBeTruthy();
  expect(screen.queryByText("Servers")).toBeNull();
  expect(
    screen.queryByText("services.status.installationStates.INSTALLED"),
  ).toBeNull();
});
it("renders confirmed stopped zero and does not invent zero when data is missing", () => {
  const first = show(reading(0, "stopped"));
  expect(screen.getByText("0 / 20")).toBeTruthy();
  first.unmount();
  show();
  expect(screen.getByText("— / —")).toBeTruthy();
});
it("opens description from the card, saves through the existing API and updates the card cache", async () => {
  show();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.cards.addDescription" }),
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "New community" },
  });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("New community")).toBeTruthy();
  expect(mocks.description).toHaveBeenCalledWith(service.id, {
    description: "New community",
    expectedUpdatedAt: service.updatedAt,
  });
});
it("opens the independent menu without following the card link", async () => {
  const view = show();
  const trigger = screen.getByRole("button", {
    name: "dashboard.cards.actions",
  });
  expect(trigger.closest("a")).toBeNull();
  expect(view.container.querySelector("a button")).toBeNull();
  fireEvent.click(trigger);
  expect(
    (
      await screen.findByRole("menuitem", { name: "appearance.artwork" })
    ).getAttribute("href"),
  ).toBe(`/services/${service.id}/configuration#service-artwork`);
  fireEvent.click(
    screen.getByRole("menuitem", { name: "services.description.edit" }),
  );
  await screen.findByRole("dialog");
});
it("protects an unsaved description when closing the modal", async () => {
  show();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.cards.addDescription" }),
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByRole("button", { name: "common.close" }));
  await screen.findByRole("alertdialog");
  expect(mocks.description).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "common.unsaved.discard" }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("uses the active command state before older runtime telemetry", () => {
  show({
    ...reading(0, "stopped"),
    activeOperation: {
      id: "job",
      type: "START",
      status: "RUNNING",
      outcomeUnknown: false,
    },
  });
  expect(screen.getByText("services.power.states.starting")).toBeTruthy();
  expect(screen.queryByText("services.power.states.stopped")).toBeNull();
});
it("uses a newer confirmed Minecraft status before a cached stopped process reading", () => {
  const metrics = reading(3);
  show({
    ...metrics,
    running: false,
    measuredAt: new Date(Date.now() - 5000).toISOString(),
  });
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
  expect(screen.getByText("3 / 20")).toBeTruthy();
  expect(screen.queryByText("services.power.states.stopped")).toBeNull();
});

it("pins the service into the sidebar immediately and isolates favorites between accounts", async () => {
  show(undefined, true);
  expect(screen.getByText("sidebar.favorites.empty")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "dashboard.cards.pin" }));
  expect(await screen.findByRole("link", { name: service.name })).toBeTruthy();
  expect(useServiceFavorites.getState().byUser[7]).toEqual([service.id]);
  expect(useServiceFavorites.getState().byUser[8]).toBeUndefined();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.cards.unpin" }),
  );
  expect(screen.queryByRole("link", { name: service.name })).toBeNull();
});

it("saves explicit web links through the independent card menu", async () => {
  vi.spyOn(servicePresentationApi, "get").mockResolvedValue({
    id: service.id,
    links: [],
    updatedAt: service.updatedAt,
  });
  const save = vi.spyOn(servicePresentationApi, "save").mockResolvedValue({
    id: service.id,
    links: [{ kind: "panel", url: "https://bot.example.com/" }],
    updatedAt: "2026-11-29T12:00:00Z",
  });
  show();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.cards.actions" }),
  );
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "dashboard.cards.editLinks" }),
  );
  const input = await screen.findByRole("textbox", {
    name: "dashboard.cards.linkKinds.panel",
  });
  fireEvent.change(input, { target: { value: "https://bot.example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(save).toHaveBeenCalledWith(
    service.id,
    {
      links: [{ kind: "panel", url: "https://bot.example.com/" }],
      expectedUpdatedAt: service.updatedAt,
    },
    false,
  );
  expect(
    screen
      .getByRole("link", { name: /dashboard.cards.linkKinds.panel/ })
      .getAttribute("href"),
  ).toBe("https://bot.example.com/");
});
