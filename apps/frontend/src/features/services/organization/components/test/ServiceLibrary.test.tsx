// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  defaultServiceOrganization,
  type ServiceOrganizationSnapshot,
  type ServiceSummary,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { SessionUser } from "@/shared/session/model/types";
import { useServiceFavorites } from "../../../favorites/model/serviceFavorites.store";
import { ServiceLibrary } from "../ServiceLibrary";
const mock = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  readings: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("../../api/serviceOrganization.api", () => ({
  serviceOrganizationApi: { get: mock.get, save: mock.save },
}));
vi.mock("../../../dashboard/hooks/useServiceCardMetrics", () => ({
  useServiceCardMetrics: (services: ServiceSummary[]) => {
    mock.readings(services.map((service) => service.id));
    return {
      data: [],
      initialLoading: false,
      isFetching: false,
      refetch: mock.refetch,
    };
  },
}));
vi.mock("../../../dashboard/components/ServiceCard", () => ({
  ServiceCard: ({ service }: { service: ServiceSummary }) => (
    <article>{service.name}</article>
  ),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) =>
      options?.name ? `${key}:${options.name}` : key,
    i18n: { language: "en" },
  }),
}));
const groupId = "20d8d719-e2ea-4c62-9d76-0f8221d7927d";
const services: ServiceSummary[] = [
  {
    id: "game-one",
    name: "Minecraft Test",
    categoryId: "games",
    category: { key: "minecraft", name: "Minecraft" },
    userId: 7,
    installStatus: "INSTALLED",
    createdAt: "2026-01-01",
    updatedAt: null,
    egg: null,
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
  },
  {
    id: "bot-one",
    name: "Discord Test",
    categoryId: "bots",
    category: { key: "discord_bot", name: "Discord" },
    userId: 7,
    installStatus: "DRAFT",
    createdAt: "2026-02-01",
    updatedAt: null,
    egg: null,
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
  },
];
let server: ServiceOrganizationSnapshot, client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  server = defaultServiceOrganization();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuthStore.setState({
    user: { id: 7, permissions: [] } as unknown as SessionUser,
    sessionVersion: 1,
  });
  useServiceFavorites.setState({ byUser: {} });
  mock.get.mockImplementation(() => Promise.resolve(structuredClone(server)));
  mock.save.mockImplementation((input: ServiceOrganizationSnapshot) => {
    server = {
      data: structuredClone(input.data),
      revision: input.revision + 1,
    };
    return Promise.resolve(structuredClone(server));
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  useAuthStore.setState({ user: null });
});
async function show(organizing = true, category?: "bot") {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ServiceLibrary
          services={services}
          userId={7}
          initialOrganizing={organizing}
          category={category}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "dashboard.organization.newGroup",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
}
const moveSelect = (name: string) =>
  screen.getByRole("combobox", {
    name: `dashboard.organization.moveService:${name}`,
  });
it("creates a private group, moves a service with keyboard controls and undoes the move", async () => {
  await show();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.organization.newGroup" }),
  );
  fireEvent.change(screen.getByLabelText("dashboard.organization.groupName"), {
    target: { value: "Production" },
  });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const id = server.data.groups[0].id;
  fireEvent.change(moveSelect("Minecraft Test"), { target: { value: id } });
  await waitFor(() =>
    expect(server.data.groups[0].serviceIds).toEqual(["game-one"]),
  );
  await waitFor(() =>
    expect((moveSelect("Minecraft Test") as HTMLSelectElement).disabled).toBe(
      false,
    ),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.organization.undo" }),
  );
  await waitFor(() => expect(server.data.groups[0].serviceIds).toEqual([]));
  expect(mock.readings.mock.calls.every(([ids]) => ids.length === 0)).toBe(
    true,
  );
});
it("preserves other categories when moving a filtered service", async () => {
  server.data.groups = [
    {
      id: groupId,
      name: "Games and bots",
      color: "blue",
      collapsed: false,
      serviceIds: ["game-one"],
    },
  ];
  await show(true, "bot");
  fireEvent.change(moveSelect("Discord Test"), { target: { value: groupId } });
  await waitFor(() =>
    expect(server.data.groups[0].serviceIds).toEqual(["game-one", "bot-one"]),
  );
  expect(server.data.order).toContain("game-one");
});
it("deletes a group while keeping all services and permissions outside the organization API", async () => {
  server.data.groups = [
    {
      id: groupId,
      name: "Production",
      color: "blue",
      collapsed: false,
      serviceIds: ["game-one"],
    },
  ];
  await show();
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.organization.deleteGroup" }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "common.confirm",
    }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(server.data.groups).toEqual([]);
  expect(screen.getByText("Minecraft Test")).toBeTruthy();
  expect(screen.getByText("Discord Test")).toBeTruthy();
});
it("does not request metrics for collapsed services or for organization rows", async () => {
  server.data.groups = [
    {
      id: groupId,
      name: "Production",
      color: "blue",
      collapsed: true,
      serviceIds: services.map((service) => service.id),
    },
  ];
  await show(false);
  expect(
    mock.readings.mock.calls[mock.readings.mock.calls.length - 1][0],
  ).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: /Production/ }));
  await screen.findByText("Minecraft Test");
  expect(
    mock.readings.mock.calls[mock.readings.mock.calls.length - 1][0],
  ).toHaveLength(2);
});
it("restores the saved layout and exposes an inline error when a save fails", async () => {
  await show();
  mock.save.mockRejectedValue(new Error("Offline"));
  fireEvent.change(
    screen.getByRole("combobox", { name: "dashboard.organization.sortLabel" }),
    { target: { value: "name-asc" } },
  );
  expect((await screen.findByRole("alert")).textContent).toBe(
    "dashboard.organization.saveFailed",
  );
  expect(
    (
      screen.getByRole("combobox", {
        name: "dashboard.organization.sortLabel",
      }) as HTMLSelectElement
    ).value,
  ).toBe("newest");
});

it("reloads the newer account revision after another tab changes the layout", async () => {
  await show();
  mock.save.mockImplementation(() => {
    server = {
      ...server,
      revision: 5,
      data: {
        ...server.data,
        preferences: { ...server.data.preferences, sort: "oldest" },
      },
    };
    return Promise.reject({ isAxiosError: true, response: { status: 409 } });
  });
  fireEvent.change(
    screen.getByRole("combobox", { name: "dashboard.organization.sortLabel" }),
    { target: { value: "name-asc" } },
  );
  await screen.findByText("dashboard.organization.conflict");
  await waitFor(() =>
    expect(
      (
        screen.getByRole("combobox", {
          name: "dashboard.organization.sortLabel",
        }) as HTMLSelectElement
      ).value,
    ).toBe("oldest"),
  );
  expect(mock.get).toHaveBeenCalledTimes(2);
  expect(
    screen.queryByRole("button", { name: "dashboard.organization.undo" }),
  ).toBeNull();
});

it("keeps browsing usable but disables organization when preferences cannot be loaded", async () => {
  mock.get.mockRejectedValue(new Error("Offline"));
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ServiceLibrary services={services} userId={7} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("dashboard.organization.loadFailed");
  expect(screen.getByText("Minecraft Test")).toBeTruthy();
  expect(
    (
      screen.getByRole("button", {
        name: "dashboard.organization.newGroup",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(mock.save).not.toHaveBeenCalled();
});
