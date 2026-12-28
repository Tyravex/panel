// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { createInstance } from "i18next";
import type { ServiceInvitationSummary } from "@shared/types";
import pl from "@/shared/i18n/locales/pl/serviceMembers.json";
import en from "@/shared/i18n/locales/en/serviceMembers.json";
import { PendingServiceInvitations } from "../PendingServiceInvitations";

const mock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  actor: 7 as number | undefined,
  session: 1,
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mock.get, post: mock.post },
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({
      user: mock.actor === undefined ? undefined : { id: mock.actor },
      sessionVersion: mock.session,
    }),
}));
const i18n = createInstance();
void i18n.init({
  lng: "pl",
  fallbackLng: "en",
  initAsync: false,
  resources: { pl: { translation: pl }, en: { translation: en } },
});
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }),
}));
let client: QueryClient;
const invitation: ServiceInvitationSummary = {
  id: "invite-1",
  serviceId: "service-1",
  serviceName: "Minecraft Test",
  username: "recipient",
  inviterUsername: "admin",
  serviceCategoryKey: "minecraft",
  permissions: [
    "service:view",
    "service:console:view",
    "service:power:start",
    "service:power:stop",
  ],
  createdAt: "2026-12-03T08:00:00Z",
  expiresAt: "2099-12-03T08:00:00Z",
};
beforeEach(() => {
  mock.get.mockReset().mockResolvedValue({ data: [invitation] });
  mock.post.mockReset().mockResolvedValue({ data: { accepted: true } });
  mock.actor = 7;
  mock.session = 1;
  void i18n.changeLanguage("pl");
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.restoreAllMocks();
});
const view = () => (
  <QueryClientProvider client={client}>
    <MemoryRouter>
      <PendingServiceInvitations />
    </MemoryRouter>
  </QueryClientProvider>
);

it("shows the inviter, expiry, full permission details and pending count without loading private service resources", async () => {
  render(view());
  await screen.findByText("Minecraft Test");
  expect(screen.getByText("Zaprasza: admin")).toBeTruthy();
  expect(screen.getByText("1 oczekujące")).toBeTruthy();
  expect(screen.getByText(/Ważne do:/)).toBeTruthy();
  const details = screen.getByText("Zobacz uprawnienia").closest("details")!;
  fireEvent.click(screen.getByText("Zobacz uprawnienia"));
  expect(details.open).toBe(true);
  expect(within(details).getAllByRole("listitem")).toHaveLength(4);
  expect(
    mock.get.mock.calls.every(
      ([url]) => url === "/services/invitations/pending",
    ),
  ).toBe(true);
});

it("accepts once, refreshes the dashboard, and offers an explicit service link", async () => {
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(view());
  fireEvent.click(
    await screen.findByRole("button", { name: "Przyjmij zaproszenie" }),
  );
  await screen.findByText("Przyjęto zaproszenie do usługi „Minecraft Test”.");
  expect(mock.post).toHaveBeenCalledExactlyOnceWith(
    "/services/invitations/invite-1/accept",
  );
  expect(
    screen.getByRole("link", { name: "Otwórz usługę" }).getAttribute("href"),
  ).toBe("/services/service-1");
  expect(screen.queryByRole("article")).toBeNull();
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["user-services", 7] });
});

it("declines without granting access or opening the service", async () => {
  render(view());
  fireEvent.click(await screen.findByRole("button", { name: "Odrzuć" }));
  await screen.findByText("Odrzucono zaproszenie do usługi „Minecraft Test”.");
  expect(mock.post).toHaveBeenCalledExactlyOnceWith(
    "/services/invitations/invite-1/decline",
  );
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("article")).toBeNull();
});

it("keeps the invitation after an API failure and permits an explicit retry", async () => {
  mock.post.mockRejectedValueOnce(new Error("expired"));
  render(view());
  fireEvent.click(
    await screen.findByRole("button", { name: "Przyjmij zaproszenie" }),
  );
  await screen.findByRole("alert");
  expect(screen.getByRole("article")).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Przyjmij zaproszenie" }));
  await screen.findByRole("link", { name: "Otwórz usługę" });
  expect(mock.post).toHaveBeenCalledTimes(2);
});

it("disables both decisions while a request is pending", async () => {
  mock.post.mockReturnValue(new Promise(() => {}));
  render(view());
  const accept = await screen.findByRole("button", {
    name: "Przyjmij zaproszenie",
  });
  fireEvent.click(accept);
  fireEvent.click(accept);
  expect(
    screen
      .getByRole("button", { name: "Przyjmowanie…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(
    screen.getByRole("button", { name: "Odrzuć" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(mock.post).toHaveBeenCalledTimes(1);
});

it("disables expired invitations", async () => {
  mock.get.mockResolvedValue({
    data: [{ ...invitation, expiresAt: "2020-01-01T00:00:00Z" }],
  });
  render(view());
  await screen.findByText("Zaproszenie wygasło");
  expect(
    screen
      .getByRole("button", { name: "Przyjmij zaproszenie" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mock.post).not.toHaveBeenCalled();
});

it("clears invitation data when the account changes", async () => {
  const rendered = render(view());
  await screen.findByText("Minecraft Test");
  mock.actor = 8;
  mock.session = 2;
  mock.get.mockResolvedValue({ data: [] });
  rendered.rerender(view());
  expect(screen.queryByText("Minecraft Test")).toBeNull();
  await waitFor(() => expect(mock.get).toHaveBeenCalledTimes(2));
});

it("never queries without an account", async () => {
  mock.actor = undefined;
  render(view());
  expect(screen.queryByRole("region")).toBeNull();
  expect(mock.get).not.toHaveBeenCalled();
});

it("hides an empty invitation list after loading", async () => {
  mock.get.mockResolvedValue({ data: [] });
  render(view());
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(mock.get).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("region")).toBeNull();
});

it("shows a loading failure and retries only after an explicit refresh", async () => {
  mock.get.mockRejectedValueOnce(new Error("unavailable"));
  render(view());
  await screen.findByRole("alert");
  expect(mock.get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "common.refresh" }));
  await screen.findByText("Minecraft Test");
  expect(mock.get).toHaveBeenCalledTimes(2);
  expect(mock.post).not.toHaveBeenCalled();
});

it("renders English invitation actions and metadata", async () => {
  await i18n.changeLanguage("en");
  render(view());
  await screen.findByText("Invited by: admin");
  expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
  expect(screen.getByText("View permissions")).toBeTruthy();
  expect(screen.getByText("1 pending")).toBeTruthy();
});
