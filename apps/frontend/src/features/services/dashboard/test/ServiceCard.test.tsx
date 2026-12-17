// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ServiceCardMetrics, ServiceSummary } from "@shared/types";
import { ServiceCard } from "../components/ServiceCard";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { toast } from "@/shared/ui/toast";
vi.mock("@/features/artwork/ServiceCardArtwork", () => ({
  ServiceCardArtwork: () => null,
}));
vi.mock("../components/ServiceCardIcon", () => ({
  ServiceCardIcon: () => null,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("@/shared/ui/toast", () => ({
  toast: {
    loading: vi.fn(() => "mutation-toast"),
    success: vi.fn(),
    error: vi.fn(),
  },
}));
const service: ServiceSummary = {
  id: "service-1",
  name: "Community",
  description: "A friendly Minecraft community.",
  connectionAddress: "private.example.net:25570",
  userId: 7,
  categoryId: "category",
  category: { key: "server", name: "Game server" },
  installStatus: "INSTALLED",
  memoryMb: 1024,
  cpuPercent: 50,
  diskMb: 4096,
  egg: null,
  createdAt: "",
  updatedAt: "",
};
const metrics: ServiceCardMetrics = {
  serviceId: service.id,
  availability: "available",
  running: true,
  memoryBytes: 512 * 1048576,
  cpuPercent: 0,
  diskBytes: 1024 * 1048576,
  measuredAt: new Date().toISOString(),
};
it("shows checking on the first load and keeps the known status during refresh", () => {
  const view = render(
    <MemoryRouter>
      <ServiceCard service={service} loading />
    </MemoryRouter>,
  );
  expect(screen.getByText("dashboard.cards.checking")).toBeTruthy();
  expect(screen.queryByText("services.power.states.unknown")).toBeNull();
  view.rerender(
    <MemoryRouter>
      <ServiceCard service={service} metrics={metrics} refreshing />
    </MemoryRouter>,
  );
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
  expect(screen.queryByText("dashboard.cards.checking")).toBeNull();
  expect(screen.queryByText("services.power.states.unknown")).toBeNull();
});
afterEach(() => {
  cleanup();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  vi.clearAllMocks();
});
it("renders description, a real address, measured zero and usage against limits", () => {
  render(
    <MemoryRouter>
      <ServiceCard service={service} metrics={metrics} />
    </MemoryRouter>,
  );
  expect(screen.getByText(service.description!)).toBeTruthy();
  expect(screen.getByText(service.connectionAddress!)).toBeTruthy();
  expect(screen.getByText("512 MiB")).toBeTruthy();
  expect(screen.getByText("0.0 %")).toBeTruthy();
  expect(screen.getAllByRole("progressbar")).toHaveLength(3);
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
});
it("keeps the node flag beside the status and hides it without network read permission", () => {
  const view = render(
    <MemoryRouter>
      <ServiceCard
        service={{ ...service, nodeCountry: "DE" }}
        metrics={metrics}
      />
    </MemoryRouter>,
  );
  const flag = screen.getByRole("img", { name: "dashboard.cards.location" });
  expect(flag.classList.contains("fi-de")).toBe(true);
  expect(flag.parentElement?.textContent).toContain(
    "services.power.states.running",
  );
  expect(flag.nextElementSibling?.textContent).toContain(
    "services.power.states.running",
  );
  usePrivacyMode.setState({ enabled: true });
  view.rerender(
    <MemoryRouter>
      <ServiceCard
        service={{
          ...service,
          nodeCountry: "DE",
          access: {
            serviceId: service.id,
            ownerId: 7,
            isOwner: false,
            permissions: ["service:view"],
          },
        }}
        metrics={metrics}
      />
    </MemoryRouter>,
  );
  expect(
    screen.queryByRole("img", { name: "dashboard.cards.location" }),
  ).toBeNull();
  expect(view.container.innerHTML).not.toContain("fi-de");
});
it("never presents disconnected or stale readings as zero or a confirmed offline process", () => {
  render(
    <MemoryRouter>
      <ServiceCard
        service={service}
        metrics={{ ...metrics, availability: "agent-offline", running: null }}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByText("512 MiB")).toBeNull();
  expect(screen.queryByText("0.0 %")).toBeNull();
  expect(screen.getByText("dashboard.cards.agentOffline")).toBeTruthy();
  expect(screen.queryByText("services.power.states.stopped")).toBeNull();
});
it("copies the real address in privacy mode without exposing it in the confirmation or rendered markup", async () => {
  usePrivacyMode.setState({ enabled: true, hideEmails: false });
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const { container } = render(
    <MemoryRouter>
      <ServiceCard service={service} metrics={metrics} />
    </MemoryRouter>,
  );
  expect(container.innerHTML).not.toContain("private.example.net");
  fireEvent.click(
    screen.getByRole("button", { name: "dashboard.cards.copyAddress" }),
  );
  await vi.waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith(
      "dashboard.cards.addressCopied",
      {
        id: `clipboard:${service.id}`,
        context: { id: service.id, name: service.name },
      },
    ),
  );
  expect(writeText).toHaveBeenCalledWith(service.connectionAddress);
});

it("uses one whole-card link and keeps configured external links and controls independent", () => {
  const { container } = render(
    <MemoryRouter>
      <ServiceCard
        service={{
          ...service,
          webLinks: [
            { kind: "panel", url: "https://bot.example.com/" },
            { kind: "map", url: "https://map.example.com/" },
          ],
        }}
        metrics={metrics}
      />
    </MemoryRouter>,
  );
  expect(
    screen
      .getByRole("link", { name: "dashboard.cards.open" })
      .getAttribute("href"),
  ).toBe(`/services/${service.id}`);
  expect(
    screen
      .getByRole("link", { name: /dashboard.cards.linkKinds.map/ })
      .getAttribute("href"),
  ).toBe("https://map.example.com/");
  expect(container.querySelector("a button")).toBeNull();
  expect(container.querySelector("a a")).toBeNull();
  expect(container.textContent).not.toContain("RCON");
});

it("removes external destinations from rendered markup in privacy mode", () => {
  usePrivacyMode.setState({ enabled: true });
  const { container } = render(
    <MemoryRouter>
      <ServiceCard
        service={{
          ...service,
          webLinks: [
            { kind: "panel", url: "https://bot.private.example.com/" },
          ],
        }}
        metrics={metrics}
      />
    </MemoryRouter>,
  );
  expect(container.innerHTML).not.toContain("bot.private.example.com");
});
