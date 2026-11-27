// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ServiceCardMetrics, ServiceSummary } from "@shared/types";
import { ServiceCard } from "../components/ServiceCard";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { toast } from "sonner";
vi.mock("@/features/artwork/ServiceCardArtwork", () => ({
  ServiceCardArtwork: () => null,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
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
  measuredAt: "2026-11-26T12:00:00Z",
};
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
  expect(
    screen.getByText("dashboard.serviceDetails.statusOnline"),
  ).toBeTruthy();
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
  expect(
    screen.queryByText("dashboard.serviceDetails.statusOffline"),
  ).toBeNull();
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
    expect(toast.success).toHaveBeenCalledWith("dashboard.cards.addressCopied"),
  );
  expect(writeText).toHaveBeenCalledWith(service.connectionAddress);
});
